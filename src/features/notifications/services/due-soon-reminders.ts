import "server-only";

import { and, eq, gt, isNull, lte } from "drizzle-orm";

import { db } from "@/db/client";
import { catalogItems } from "@/db/schema/catalogs";
import { followUps } from "@/db/schema/follow-ups";
import { memberships } from "@/db/schema/memberships";
import { prospects } from "@/db/schema/prospects";
import { tenants } from "@/db/schema/tenants";
import { fullName } from "@/lib/utils/format";
import { DEFAULT_TIME_ZONE } from "@/lib/utils/time-zone";

import { DUE_SOON_AHEAD_MINUTES, DUE_SOON_LATE_MINUTES, dueSoonNotice } from "./due-soon-notice";
import { notify, type NewNotification } from "./notify";

export type DueSoonResult = { tenantId: string; notified: number; error?: string };

/**
 * Tells each seller about their follow-ups coming up shortly ("Juan Pérez · Llamada a las 10:30"),
 * once per follow-up and time: the dedupe key makes overlapping or repeated runs harmless. The
 * notice goes out as a push too (`notify`), and opens the lead.
 */
export async function sendDueSoonReminders(now = new Date()): Promise<DueSoonResult[]> {
  const from = new Date(now.getTime() - DUE_SOON_LATE_MINUTES * 60_000);
  const to = new Date(now.getTime() + DUE_SOON_AHEAD_MINUTES * 60_000);
  const rows = await db
    .select({
      id: followUps.id,
      tenantId: followUps.tenantId,
      userId: followUps.assignedUserId,
      title: followUps.title,
      dueAt: followUps.dueAt,
      prospectId: prospects.id,
      firstName: prospects.firstName,
      lastName: prospects.lastName,
      typeLabel: catalogItems.label,
      settings: tenants.settings,
    })
    .from(followUps)
    .innerJoin(
      prospects,
      and(eq(prospects.tenantId, followUps.tenantId), eq(prospects.id, followUps.prospectId)),
    )
    .innerJoin(
      memberships,
      and(
        eq(memberships.tenantId, followUps.tenantId),
        eq(memberships.userId, followUps.assignedUserId),
      ),
    )
    .innerJoin(tenants, eq(tenants.id, followUps.tenantId))
    .leftJoin(
      catalogItems,
      and(eq(catalogItems.tenantId, followUps.tenantId), eq(catalogItems.id, followUps.typeId)),
    )
    .where(
      and(
        eq(followUps.status, "pending"),
        gt(followUps.dueAt, from),
        lte(followUps.dueAt, to),
        isNull(prospects.deletedAt),
        eq(memberships.isActive, true),
        eq(tenants.isActive, true),
      ),
    );

  const byTenant = new Map<string, NewNotification[]>();
  for (const r of rows) {
    const notice = dueSoonNotice(
      { ...r, prospectName: fullName(r.firstName, r.lastName) },
      r.settings.timezone || DEFAULT_TIME_ZONE,
    );
    byTenant.set(r.tenantId, [
      ...(byTenant.get(r.tenantId) ?? []),
      { userId: r.userId, ...notice },
    ]);
  }

  const results: DueSoonResult[] = [];
  for (const [tenantId, items] of byTenant) {
    try {
      results.push({ tenantId, notified: (await notify(db, tenantId, items)).length });
    } catch (e) {
      console.error(`[due-soon-reminders] tenant ${tenantId} failed`, e);
      results.push({ tenantId, notified: 0, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return results;
}
