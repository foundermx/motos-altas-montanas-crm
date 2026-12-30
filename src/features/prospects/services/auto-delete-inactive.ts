import "server-only";

import { subMonths } from "date-fns";
import { count, type SQL, and, asc, eq, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { pipelineStages } from "@/db/schema/catalogs";
import { prospects } from "@/db/schema/prospects";
import { tenants } from "@/db/schema/tenants";
import { recordActivity } from "@/lib/audit/record-activity";
import { fullName } from "@/lib/utils/format";

import { prospectLastActivityAt } from "../queries/prospect-activity";
import { tenantProspectAutoDeleteMonths } from "./prospect-retention";

/** Prospects soft-deleted per transaction. */
const BATCH_SIZE = 500;

export type TenantAutoDeleteResult = {
  tenantId: string;
  months: number;
  /** ISO instant: prospects inactive since before it were deleted. */
  cutoff: string;
  deleted: number;
  error?: string;
};

/**
 * Daily job: soft-deletes (`deletionReason = inactivity`) every live, non-converted **cold**
 * prospect whose last activity is older than the tenant's `prospectAutoDeleteMonths`. Warm and hot
 * leads are never auto-deleted (nor those without a seller): `stale-lead-alerts.ts` notifies their seller and branch managers
 * instead. Each deletion is audited as `prospect.deleted` (system actor). Idempotent: deleted rows
 * are never selected again.
 */
export async function autoDeleteInactiveProspects(
  now = new Date(),
): Promise<TenantAutoDeleteResult[]> {
  const rows = await db
    .select({ id: tenants.id, settings: tenants.settings })
    .from(tenants)
    .where(eq(tenants.isActive, true))
    .orderBy(asc(tenants.createdAt));

  const results: TenantAutoDeleteResult[] = [];
  for (const tenant of rows) {
    const months = tenantProspectAutoDeleteMonths(tenant.settings);
    const cutoff = subMonths(now, months);
    let deleted = 0;
    let error: string | undefined;
    try {
      for (;;) {
        const batch = await deleteBatch(tenant.id, cutoff, months, now);
        deleted += batch;
        if (batch < BATCH_SIZE) break;
      }
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      console.error(`[auto-delete-prospects] tenant ${tenant.id} failed after ${deleted}`, e);
    }
    results.push({
      tenantId: tenant.id,
      months,
      cutoff: cutoff.toISOString(),
      deleted,
      ...(error ? { error } : {}),
    });
  }
  return results;
}

/** What the job deletes: live, cold, with a seller, not sold and without activity since `cutoff`. */
function isAutoDeletable(tenantId: string, cutoff: Date): SQL {
  return and(
    eq(prospects.tenantId, tenantId),
    isNull(prospects.deletedAt),
    eq(prospects.temperature, "cold"),
    // A free lead waits for a manager: nobody could have worked it.
    isNotNull(prospects.assignedUserId),
    ne(pipelineStages.category, "converted"),
    sql`${prospectLastActivityAt} < ${cutoff.toISOString()}::timestamptz`,
  )!;
}

/** How many leads a run with that cutoff would delete (preview in Configuración). */
export async function autoDeleteCandidates(tenantId: string, cutoff: Date): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(prospects)
    .innerJoin(
      pipelineStages,
      and(
        eq(pipelineStages.id, prospects.stageId),
        eq(pipelineStages.tenantId, prospects.tenantId),
      ),
    )
    .where(isAutoDeletable(tenantId, cutoff));
  return row?.total ?? 0;
}

async function deleteBatch(
  tenantId: string,
  cutoff: Date,
  months: number,
  now: Date,
): Promise<number> {
  return db.transaction(async (tx) => {
    const candidates = await tx
      .select({ id: prospects.id })
      .from(prospects)
      .innerJoin(
        pipelineStages,
        and(
          eq(pipelineStages.id, prospects.stageId),
          eq(pipelineStages.tenantId, prospects.tenantId),
        ),
      )
      .where(isAutoDeletable(tenantId, cutoff))
      .orderBy(asc(prospects.createdAt))
      .limit(BATCH_SIZE);
    if (candidates.length === 0) return 0;

    const deleted = await tx
      .update(prospects)
      .set({ deletedAt: now, deletionReason: "inactivity", deletedByUserId: null })
      .where(
        and(
          eq(prospects.tenantId, tenantId),
          isNull(prospects.deletedAt),
          inArray(
            prospects.id,
            candidates.map((c) => c.id),
          ),
        ),
      )
      .returning({
        id: prospects.id,
        folio: prospects.folio,
        firstName: prospects.firstName,
        lastName: prospects.lastName,
        branchId: prospects.branchId,
      });

    for (const p of deleted) {
      await recordActivity(tx, {
        tenantId,
        actorUserId: null,
        action: "prospect.deleted",
        entityType: "prospect",
        entityId: p.id,
        entityLabel: fullName(p.firstName, p.lastName),
        branchId: p.branchId,
        metadata: { reason: "inactivity", folio: p.folio, inactiveMonths: months },
      });
    }
    return deleted.length;
  });
}
