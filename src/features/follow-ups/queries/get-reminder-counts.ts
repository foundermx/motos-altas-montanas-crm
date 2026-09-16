import "server-only";

import { and, eq, sql } from "drizzle-orm";
import { endOfDay, startOfDay } from "date-fns";

import { db } from "@/db/client";
import { followUps } from "@/db/schema/follow-ups";
import { prospects } from "@/db/schema/prospects";
import { scopeCondition } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";
import { inZone, tenantTimeZone } from "@/lib/utils/time-zone";

export type ReminderCounts = { overdue: number; today: number };

/**
 * In-app reminder counters for the current user's OWN pending follow-ups (sidebar badge):
 * overdue = due before the start of today, today = due sometime today. Tenant time zone.
 */
export async function getReminderCounts(ctx: TenantContext): Promise<ReminderCounts> {
  const now = inZone(new Date(), tenantTimeZone(ctx));
  const dayStart = startOfDay(now).toISOString();
  const dayEnd = endOfDay(now).toISOString();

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
