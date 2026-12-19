import "server-only";

import { subDays } from "date-fns";
import { aliasedTable, and, count, desc, eq, gte, or, sql } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/db/client";
import { activityLogs } from "@/db/schema/activity-logs";
import { users } from "@/db/schema/auth";
import { branches } from "@/db/schema/branches";
import {
  prospectCreationExceptions,
  type ProspectExceptionStatus,
} from "@/db/schema/prospect-creation-exceptions";
import { assertCan } from "@/lib/permissions/can";
import { scopeCondition } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";

export type ExceptionListItem = {
  id: string;
  status: ProspectExceptionStatus;
  sellerName: string;
  branchName: string | null;
  overdueCount: number;
  reason: string | null;
  createdAt: Date;
  decidedByName: string | null;
  decidedAt: Date | null;
  expiresAt: Date | null;
  usedAt: Date | null;
  /** Why it was rejected (the authorizer's words, from the permanent activity log). */
  rejectionReason: string | null;
};

const HISTORY_DAYS = 30;

const t = prospectCreationExceptions;

/** Tenant-wide authorizers see every request; a branch manager only those of their branch. */
function exceptionScope(ctx: TenantContext) {
  return scopeCondition(ctx, {
    tenantId: t.tenantId,
    branchId: t.branchId,
    assignedUserId: t.sellerUserId,
  });
}

/** Pending requests first (the longest wait on top) + the last 30 days of resolved ones. Authorizers only. */
export async function listProspectExceptions(ctx: TenantContext): Promise<ExceptionListItem[]> {
  assertCan(ctx, "prospects:authorize_exception");
  const seller = aliasedTable(users, "seller");
  const decider = aliasedTable(users, "decider");

  return db
    .select({
      id: t.id,
      status: t.status,
      sellerName: seller.name,
      branchName: branches.name,
      overdueCount: t.overdueCount,
      reason: t.reason,
      createdAt: t.createdAt,
      decidedByName: decider.name,
      decidedAt: t.decidedAt,
      expiresAt: t.expiresAt,
      usedAt: t.usedAt,
      rejectionReason: sql<string | null>`(
        select ${activityLogs.metadata}->>'reason' from ${activityLogs}
        where ${activityLogs.tenantId} = ${t.tenantId}
          and ${activityLogs.entityId} = ${t.id}::text
          and ${activityLogs.action} = 'prospect_exception.rejected'
        order by ${activityLogs.createdAt} desc limit 1
      )`,
    })
    .from(t)
    .innerJoin(seller, eq(seller.id, t.sellerUserId))
    .leftJoin(branches, eq(branches.id, t.branchId))
    .leftJoin(decider, eq(decider.id, t.decidedByUserId))
    .where(
      and(
        exceptionScope(ctx),
        or(eq(t.status, "pending"), gte(t.createdAt, subDays(new Date(), HISTORY_DAYS))),
      ),
    )
    .orderBy(
      sql`(${t.status} = 'pending') desc`,
      sql`case when ${t.status} = 'pending' then ${t.createdAt} end asc`,
      desc(t.createdAt),
    )
    .limit(200);
}

/** Pending requests count: the menu, the phone's bar and the dashboard share one query. */
export const countPendingExceptions = cache(async (ctx: TenantContext): Promise<number> => {
  const [row] = await db
    .select({ total: count() })
    .from(t)
    .where(and(exceptionScope(ctx), eq(t.status, "pending")));
  return row?.total ?? 0;
});
