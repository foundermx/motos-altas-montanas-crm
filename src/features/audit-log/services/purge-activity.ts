import "server-only";

import { count, and, asc, eq, inArray, lt } from "drizzle-orm";

import { db } from "@/db/client";
import { activityLogs } from "@/db/schema/activity-logs";
import { tenants } from "@/db/schema/tenants";
import { recordActivity } from "@/lib/audit/record-activity";
import {
  OPERATIONAL_ACTIONS,
  retentionCutoff,
  tenantActivityRetentionMonths,
} from "@/lib/audit/retention";

/** Rows deleted per transaction: short transactions, no long locks on a busy table. */
const BATCH_SIZE = 5000;

export type TenantPurgeResult = {
  tenantId: string;
  tenantName: string;
  retentionMonths: number;
  /** ISO instant; operational rows created before it were deleted. */
  cutoff: string;
  /** Rows deleted in this run (also correct when `error` is set: batches already committed). */
  deleted: number;
  /** Set when this tenant's purge stopped early; other tenants are still processed. */
  error?: string;
};

/**
 * Deletes the operational echo of the audit log (interactions, follow-ups — see
 * `ACTION_RETENTION`) older than each tenant's retention window. Permanent rows are never touched.
 * Idempotent and safe to re-run: a second run within the same day deletes nothing.
 *
 * Evidence: the first non-empty batch inserts ONE permanent `tenant.activity_purged` row and every
 * later batch updates its `metadata.deleted` inside the same transaction as the delete, so the
 * count in the log always matches what was actually committed, even if the run dies midway.
 */
export async function purgeExpiredActivity(now = new Date()): Promise<TenantPurgeResult[]> {
  const rows = await db
    .select({ id: tenants.id, name: tenants.name, settings: tenants.settings })
    .from(tenants)
    .orderBy(asc(tenants.createdAt));

  const results: TenantPurgeResult[] = [];
  for (const tenant of rows) {
    const retentionMonths = tenantActivityRetentionMonths(tenant.settings);
    const cutoff = retentionCutoff(now, retentionMonths);
    const progress = { deleted: 0 };
    let error: string | undefined;
    try {
      await purgeTenant({ ...tenant, retentionMonths, cutoff }, progress);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      console.error(
        `[purge-activity] tenant ${tenant.id} failed after ${progress.deleted} rows`,
        e,
      );
    }
    results.push({
      tenantId: tenant.id,
      tenantName: tenant.name,
      retentionMonths,
      cutoff: cutoff.toISOString(),
      deleted: progress.deleted,
      ...(error ? { error } : {}),
    });
  }
  return results;
}

type TenantPurgeTarget = {
  id: string;
  name: string;
  retentionMonths: number;
  cutoff: Date;
};

async function purgeTenant(tenant: TenantPurgeTarget, progress: { deleted: number }) {
  let evidenceId: string | null = null;
  for (;;) {
    const batchDeleted = await db.transaction(async (tx) => {
      // `DELETE … LIMIT` does not exist in Postgres: select a batch of ids, then delete them.
      const batch = tx
        .select({ id: activityLogs.id })
        .from(activityLogs)
        .where(
          and(
            eq(activityLogs.tenantId, tenant.id),
            inArray(activityLogs.action, [...OPERATIONAL_ACTIONS]),
            lt(activityLogs.createdAt, tenant.cutoff),
          ),
        )
        .orderBy(asc(activityLogs.createdAt))
        .limit(BATCH_SIZE);
      const deleted = await tx
        .delete(activityLogs)
        .where(inArray(activityLogs.id, batch))
        .returning({ id: activityLogs.id });
      if (deleted.length === 0) return 0;

      const metadata = {
        deleted: progress.deleted + deleted.length,
        cutoff: tenant.cutoff.toISOString(),
        retentionMonths: tenant.retentionMonths,
      };
      if (evidenceId) {
        await tx.update(activityLogs).set({ metadata }).where(eq(activityLogs.id, evidenceId));
      } else {
        evidenceId = (
          await recordActivity(tx, {
            tenantId: tenant.id,
            actorUserId: null,
            action: "tenant.activity_purged",
            entityType: "tenant",
            entityId: tenant.id,
            entityLabel: tenant.name,
            metadata,
          })
        ).id;
      }
      return deleted.length;
    });
    progress.deleted += batchDeleted;
    if (batchDeleted < BATCH_SIZE) return;
  }
}

/** How many log rows a run with that cutoff would purge (preview in Configuración). */
export async function countPurgeable(tenantId: string, cutoff: Date): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(activityLogs)
    .where(
      and(
        eq(activityLogs.tenantId, tenantId),
        inArray(activityLogs.action, [...OPERATIONAL_ACTIONS]),
        lt(activityLogs.createdAt, cutoff),
      ),
    );
  return row?.total ?? 0;
}
