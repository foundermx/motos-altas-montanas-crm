import "server-only";

import { startOfDay } from "date-fns";
import { and, count, eq, isNull, lt } from "drizzle-orm";

import { db, type DbExecutor } from "@/db/client";
import { followUps } from "@/db/schema/follow-ups";
import { prospects } from "@/db/schema/prospects";
import type { TenantContext } from "@/lib/tenant/types";
import { inZone, tenantTimeZone } from "@/lib/utils/time-zone";

/** Start of "today" in the tenant's time zone: follow-ups due before it are overdue. */
export function overdueCutoff(ctx: Pick<TenantContext, "tenant">, now = new Date()): Date {
  return new Date(startOfDay(inZone(now, tenantTimeZone(ctx))).getTime());
}

/**
 * Pending follow-ups assigned to `userId` whose due date is before today (tenant time zone),
 * on live prospects. This is what blocks a seller from registering new prospects.
 */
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
    .where(
      and(
        eq(followUps.tenantId, ctx.tenantId),
        eq(followUps.assignedUserId, userId),
        eq(followUps.status, "pending"),
        lt(followUps.dueAt, overdueCutoff(ctx)),
        isNull(prospects.deletedAt),
      ),
    );
  return row?.total ?? 0;
}
