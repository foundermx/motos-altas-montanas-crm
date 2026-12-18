import "server-only";

import { and, count, eq, isNotNull, isNull, lt, type SQL } from "drizzle-orm";

import { db, type DbExecutor } from "@/db/client";
import { followUps } from "@/db/schema/follow-ups";
import { prospects } from "@/db/schema/prospects";
import type { TenantContext } from "@/lib/tenant/types";
import { tenantTimeZone } from "@/lib/utils/time-zone";

import { agendaBounds } from "../services/bucket-follow-ups";

/** Follow-ups due before this instant are overdue (`agendaBounds`: now, whatever the day). */
export function overdueCutoff(ctx: Pick<TenantContext, "tenant">, now = new Date()): Date {
  return agendaBounds(now, tenantTimeZone(ctx)).overdueBefore;
}

/**
 * What blocks a seller from registering prospects: pending follow-ups whose due date has passed, on
 * live prospects. Shared by the block and by the list of blocked sellers (/authorizations), so both
 * always agree. Needs `followUps` joined to `prospects`.
 */
export function blockingFollowUps(
  ctx: Pick<TenantContext, "tenantId" | "tenant">,
  now = new Date(),
): SQL {
  return and(
    eq(followUps.tenantId, ctx.tenantId),
    eq(followUps.status, "pending"),
    lt(followUps.dueAt, overdueCutoff(ctx, now)),
    isNull(prospects.deletedAt),
  )!;
}

/** How many overdue follow-ups (`blockingFollowUps`) are assigned to `userId`. */
export async function countOverdueFollowUps(
  ctx: Pick<TenantContext, "tenantId" | "tenant">,
  userId: string,
  executor: DbExecutor = db,
): Promise<number> {
  const [row] = await executor
    .select({ total: count() })
    .from(followUps)
    .innerJoin(
      prospects,
      and(eq(prospects.id, followUps.prospectId), eq(prospects.tenantId, followUps.tenantId)),
    )
    .where(and(blockingFollowUps(ctx), eq(followUps.assignedUserId, userId)));
  return row?.total ?? 0;
}

/** Overdue follow-ups (`blockingFollowUps`) per assigned user of the tenant: one grouped query. */
export async function countOverdueByUser(
  ctx: Pick<TenantContext, "tenantId" | "tenant">,
  now = new Date(),
): Promise<Map<string, number>> {
  const rows = await db
    .select({ userId: followUps.assignedUserId, total: count() })
    .from(followUps)
    .innerJoin(
      prospects,
      and(eq(prospects.id, followUps.prospectId), eq(prospects.tenantId, followUps.tenantId)),
    )
    .where(and(blockingFollowUps(ctx, now), isNotNull(followUps.assignedUserId)))
    .groupBy(followUps.assignedUserId);
  return new Map(rows.map((r) => [r.userId ?? "", r.total]));
}
