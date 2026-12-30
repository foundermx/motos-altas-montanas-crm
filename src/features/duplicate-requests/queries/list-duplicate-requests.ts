import "server-only";

import { subDays } from "date-fns";
import { and, count, desc, eq, gte, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { cache } from "react";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { branches } from "@/db/schema/branches";
import type { ProspectExceptionStatus } from "@/db/schema/prospect-creation-exceptions";
import { prospectDuplicateRequests } from "@/db/schema/prospect-duplicate-requests";
import { prospects } from "@/db/schema/prospects";
import { assertCan } from "@/lib/permissions/can";
import { getDataScope } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";

import { canAgreeOnDuplicate } from "../services/duplicate-rules";

export type DuplicateRequestListItem = {
  id: string;
  status: ProspectExceptionStatus;
  sellerName: string;
  branchName: string | null;
  phone: string;
  existingFolio: number;
  existingName: string;
  existingBranchName: string;
  existingSellerName: string | null;
  createdAt: Date;
  decidedByName: string | null;
  decidedAt: Date | null;
  /** «Llegamos a un acuerdo» is the original branch's call (Director/Supervisor: any). */
  canDecide: boolean;
};

const HISTORY_DAYS = 30;

const t = prospectDuplicateRequests;

/** Tenant-wide authorizers see every request; a branch manager those touching their branch. */
function duplicateScope(ctx: TenantContext): SQL | undefined {
  const scope = getDataScope(ctx);
  return and(
    eq(t.tenantId, ctx.tenantId),
    scope.kind === "branch"
      ? or(eq(t.branchId, scope.branchId), eq(prospects.branchId, scope.branchId))
      : undefined,
  );
}

const joinExisting = and(
  eq(prospects.tenantId, t.tenantId),
  eq(prospects.id, t.existingProspectId),
);

/** Pending requests first + the last 30 days of resolved ones. Authorizers only. */
export async function listDuplicateRequests(
  ctx: TenantContext,
): Promise<DuplicateRequestListItem[]> {
  assertCan(ctx, "prospects:authorize_exception");
  const seller = alias(users, "seller");
  const existingSeller = alias(users, "existing_seller");
  const decider = alias(users, "decider");
  const existingBranch = alias(branches, "existing_branch");

  const rows = await db
    .select({
      id: t.id,
      status: t.status,
      sellerUserId: t.sellerUserId,
      sellerName: seller.name,
      branchName: branches.name,
      phone: t.phone,
      existingFolio: prospects.folio,
      existingName: sql<string>`concat_ws(' ', ${prospects.firstName}, ${prospects.lastName})`,
      existingBranchId: prospects.branchId,
      existingBranchName: existingBranch.name,
      existingSellerName: existingSeller.name,
      createdAt: t.createdAt,
      decidedByName: decider.name,
      decidedAt: t.decidedAt,
    })
    .from(t)
    .innerJoin(prospects, joinExisting)
    .innerJoin(seller, eq(seller.id, t.sellerUserId))
    .innerJoin(existingBranch, eq(existingBranch.id, prospects.branchId))
    .leftJoin(branches, eq(branches.id, t.branchId))
    .leftJoin(existingSeller, eq(existingSeller.id, prospects.assignedUserId))
    .leftJoin(decider, eq(decider.id, t.decidedByUserId))
    .where(
      and(
        duplicateScope(ctx),
        or(eq(t.status, "pending"), gte(t.createdAt, subDays(new Date(), HISTORY_DAYS))),
      ),
    )
    .orderBy(sql`(${t.status} = 'pending') desc`, desc(t.createdAt))
    .limit(200);

  return rows.map(({ sellerUserId, existingBranchId, ...r }) => ({
    ...r,
    canDecide:
      r.status === "pending" &&
      sellerUserId !== ctx.userId &&
      canAgreeOnDuplicate(ctx, existingBranchId),
  }));
}

/** Pending requests count (sidebar badge). Request-memoized like the other counters. */
export const countPendingDuplicateRequests = cache(async (ctx: TenantContext): Promise<number> => {
  const [row] = await db
    .select({ total: count() })
    .from(t)
    .innerJoin(prospects, joinExisting)
    .where(and(duplicateScope(ctx), eq(t.status, "pending")));
  return row?.total ?? 0;
});
