import "server-only";

import { and, count, eq, isNull, lt } from "drizzle-orm";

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
 * Pending follow-ups assigned to `userId` whose due date has passed,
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
