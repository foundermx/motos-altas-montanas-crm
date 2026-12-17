import "server-only";

import { and, eq, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { followUps } from "@/db/schema/follow-ups";
import { prospects } from "@/db/schema/prospects";
import { scopeCondition } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";
import { tenantTimeZone } from "@/lib/utils/time-zone";

import { agendaBounds } from "../services/bucket-follow-ups";

export type ReminderCounts = { overdue: number; today: number };

/**
 * In-app reminder counters for the current user's OWN pending follow-ups (sidebar badge):
 * same buckets as the agenda (`agendaBounds`): overdue = past due, today = from now to end of day.
 */
export async function getReminderCounts(ctx: TenantContext): Promise<ReminderCounts> {
  const bounds = agendaBounds(new Date(), tenantTimeZone(ctx));
  const dayStart = bounds.overdueBefore.toISOString();
  const dayEnd = bounds.todayEnd.toISOString();

  const [row] = await db
    .select({
      overdue: sql<number>`count(*) filter (where ${followUps.dueAt} < ${dayStart}::timestamptz)::int`,
      today: sql<number>`count(*) filter (where ${followUps.dueAt} >= ${dayStart}::timestamptz and ${followUps.dueAt} <= ${dayEnd}::timestamptz)::int`,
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
      ),
    );
  return { overdue: row?.overdue ?? 0, today: row?.today ?? 0 };
}
