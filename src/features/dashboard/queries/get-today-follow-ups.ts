import "server-only";

import { and, asc, eq, sql } from "drizzle-orm";
import { endOfDay } from "date-fns";

import { inZone, tenantTimeZone } from "@/lib/utils/time-zone";

import { db } from "@/db/client";
import { followUps } from "@/db/schema/follow-ups";
import { prospects } from "@/db/schema/prospects";
import { scopeCondition } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";
import { fullName } from "@/lib/utils/format";

export type TodayFollowUp = {
  id: string;
  title: string;
  /** ISO string (serializable for client components). */
  dueAt: string;
  overdue: boolean;
  prospectId: string;
  prospectName: string;
};

/**
 * "Hoy": the actor's own pending follow-ups due today or overdue (oldest first), top N.
 * Scoped through the prospect (scopeCondition) AND pinned to the actor as assignee.
 */
export async function getTodayFollowUps(ctx: TenantContext, limit = 5): Promise<TodayFollowUp[]> {
  const now = new Date();
  const rows = await db
    .select({
      id: followUps.id,
      title: followUps.title,
      dueAt: followUps.dueAt,
      prospectId: prospects.id,
      firstName: prospects.firstName,
      lastName: prospects.lastName,
    })
    .from(followUps)
    .innerJoin(
      prospects,
      and(eq(prospects.id, followUps.prospectId), eq(prospects.tenantId, followUps.tenantId)),
    )
    .where(
      and(
        scopeCondition(ctx, {
          tenantId: prospects.tenantId,
          branchId: prospects.branchId,
          assignedUserId: prospects.assignedUserId,
          deletedAt: prospects.deletedAt,
        }),
        eq(followUps.tenantId, ctx.tenantId),
        eq(followUps.assignedUserId, ctx.userId),
        eq(followUps.status, "pending"),
        sql`${followUps.dueAt} <= ${endOfDay(inZone(now, tenantTimeZone(ctx))).toISOString()}::timestamptz`,
      ),
    )
    .orderBy(asc(followUps.dueAt))
    .limit(limit);

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    dueAt: r.dueAt.toISOString(),
    overdue: r.dueAt < now,
    prospectId: r.prospectId,
    prospectName: fullName(r.firstName, r.lastName),
  }));
}
