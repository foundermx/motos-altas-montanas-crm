import "server-only";

import { and, asc, count, countDistinct, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { branches } from "@/db/schema/branches";
import { memberships } from "@/db/schema/memberships";
import { followUps } from "@/db/schema/follow-ups";
import { prospects } from "@/db/schema/prospects";
import { assertCan } from "@/lib/permissions/can";
import type { Role } from "@/lib/permissions/roles";
import { getDataScope, resolveBranchFilter, scopeCondition } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";

import type { UserFilters } from "../schemas/user-schema";

export type UserListItem = {
  membershipId: string;
  userId: string;
  name: string;
  email: string;
  image: string | null;
  role: Role;
  branchId: string | null;
  branchName: string | null;
  isActive: boolean;
  createdAt: Date;
  whatsappPhone: string | null;
  /** Prospects currently assigned to this member (shown before deactivating). */
  assignedProspectCount: number;
  /** Pending follow-ups assigned to this member (shown before deactivating). */
  pendingFollowUpCount: number;
};

export type UserListResult = {
  items: UserListItem[];
  total: number;
  page: number;
  pageSize: number;
};

/**
 * Paginated members of the tenant visible to the actor:
 *  - tenant scope (admin, general manager): every membership;
 *  - branch scope (branch manager): memberships of their branch only.
 * Filters only narrow the scope; `resolveBranchFilter` prevents widening it.
 */
export async function listUsers(ctx: TenantContext, filters: UserFilters): Promise<UserListResult> {
  assertCan(ctx, "users:view");
  const scope = getDataScope(ctx);

  const conditions: (SQL | undefined)[] = [eq(memberships.tenantId, ctx.tenantId)];

  if (scope.kind === "branch") conditions.push(eq(memberships.branchId, scope.branchId));
  else if (scope.kind === "own") conditions.push(eq(memberships.userId, scope.userId));

  const branchId = resolveBranchFilter(ctx, filters.branchId);
  if (branchId && scope.kind === "tenant") conditions.push(eq(memberships.branchId, branchId));

  if (filters.role) conditions.push(eq(memberships.role, filters.role));
  if (filters.status === "active") conditions.push(eq(memberships.isActive, true));
  if (filters.status === "inactive") conditions.push(eq(memberships.isActive, false));

  if (filters.q) {
    const pattern = `%${filters.q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
    conditions.push(or(ilike(users.name, pattern), ilike(users.email, pattern)));
  }

  const where = and(...conditions);

  const assignedCounts = db
    .select({
      userId: prospects.assignedUserId,
      count: sql<number>`count(*)::int`.as("assigned_count"),
    })
    .from(prospects)
    .where(and(eq(prospects.tenantId, ctx.tenantId), sql`${prospects.deletedAt} is null`))
    .groupBy(prospects.assignedUserId)
    .as("ac");

  const pendingCounts = db
    .select({
      userId: followUps.assignedUserId,
      count: sql<number>`count(*)::int`.as("pending_count"),
    })
    .from(followUps)
    .where(and(eq(followUps.tenantId, ctx.tenantId), eq(followUps.status, "pending")))
    .groupBy(followUps.assignedUserId)
    .as("pc");

  const offset = (filters.page - 1) * filters.pageSize;

  const [rows, [totalRow]] = await Promise.all([
    db
      .select({
        membershipId: memberships.id,
        userId: memberships.userId,
        name: users.name,
        email: users.email,
        image: users.image,
        role: memberships.role,
        branchId: memberships.branchId,
        branchName: branches.name,
        isActive: memberships.isActive,
        whatsappPhone: memberships.whatsappPhone,
        createdAt: memberships.createdAt,
        assignedProspectCount: sql<number>`coalesce(${assignedCounts.count}, 0)`,
        pendingFollowUpCount: sql<number>`coalesce(${pendingCounts.count}, 0)`,
      })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .leftJoin(branches, eq(branches.id, memberships.branchId))
      .leftJoin(assignedCounts, eq(assignedCounts.userId, memberships.userId))
      .leftJoin(pendingCounts, eq(pendingCounts.userId, memberships.userId))
      .where(where)
      .orderBy(desc(memberships.isActive), asc(users.name))
      .limit(filters.pageSize)
      .offset(offset),
    db
      .select({ total: count() })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(where),
  ]);

  return {
    items: rows,
    total: totalRow?.total ?? 0,
    page: filters.page,
    pageSize: filters.pageSize,
  };
}

export type UserStats = { total: number; active: number; roles: number };

/** Summary counters for the page header: same scope as `listUsers`, list filters ignored. */
export async function getUserStats(ctx: TenantContext): Promise<UserStats> {
  assertCan(ctx, "users:view");
  const [row] = await db
    .select({
      total: count(),
      active: sql<number>`(count(*) filter (where ${memberships.isActive}))::int`,
      roles: countDistinct(memberships.role),
    })
    .from(memberships)
    .where(
      scopeCondition(ctx, {
        tenantId: memberships.tenantId,
        branchId: memberships.branchId,
        assignedUserId: memberships.userId,
      }),
    );
  return row ?? { total: 0, active: 0, roles: 0 };
}
