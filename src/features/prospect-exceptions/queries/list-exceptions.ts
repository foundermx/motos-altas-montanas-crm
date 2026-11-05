import "server-only";

import { subDays } from "date-fns";
import { aliasedTable, and, count, desc, eq, gte, or, sql } from "drizzle-orm";

import { db } from "@/db/client";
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

/** Pending requests (oldest first) + the last 30 days of resolved ones. Authorizers only. */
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
    .orderBy(sql`(${t.status} = 'pending') desc`, desc(t.createdAt))
    .limit(200);
}

/** Pending requests count (sidebar badge). */
export async function countPendingExceptions(ctx: TenantContext): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(t)
    .where(and(exceptionScope(ctx), eq(t.status, "pending")));
  return row?.total ?? 0;
}
