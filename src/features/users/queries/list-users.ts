import "server-only";

import { and, asc, count, desc, eq, ilike, isNull, or, sql, type SQL } from "drizzle-orm";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { branches } from "@/db/schema/branches";
import { memberships } from "@/db/schema/memberships";
import { followUps } from "@/db/schema/follow-ups";
import { prospects } from "@/db/schema/prospects";
import { isOpenLead } from "@/features/dashboard/queries/shared";
import { assertCan } from "@/lib/permissions/can";
import type { Role } from "@/lib/permissions/roles";
import { getDataScope, resolveBranchFilter } from "@/lib/permissions/scope";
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
  /** Dismissed members are never listed; only their own page still shows them. */
  removedAt: Date | null;
  whatsappPhone: string | null;
  /** Prospects currently assigned to this member (shown before deactivating). */
  assignedProspectCount: number;
  /** Of those, the ones still being worked (not sold, not lost). */
  activeProspectCount: number;
  /** Last time they used the CRM; null until they come back after this was added. */
  lastSeenAt: Date | null;
  /** Inactive members: when they were taken off and who got their leads (from the activity log). */
  deactivation: { at: string; to: string | null } | null;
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
 * Dismissed members are left out. Filters only narrow the scope; `resolveBranchFilter` prevents widening it.
 */
export async function listUsers(
  ctx: TenantContext,
  filters: UserFilters,
  /** Only this membership (its own page). */
  membershipId?: string,
): Promise<UserListResult> {
  assertCan(ctx, "users:view");
  const scope = getDataScope(ctx);

  const conditions: (SQL | undefined)[] = [eq(memberships.tenantId, ctx.tenantId)];

  if (scope.kind === "branch") conditions.push(eq(memberships.branchId, scope.branchId));
  else if (scope.kind === "own") conditions.push(eq(memberships.userId, scope.userId));

  if (membershipId) conditions.push(eq(memberships.id, membershipId));
  else conditions.push(isNull(memberships.removedAt));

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
      open: sql<number>`count(*) filter (where ${isOpenLead})::int`.as("open_count"),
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
        removedAt: memberships.removedAt,
        lastSeenAt: memberships.lastSeenAt,
        deactivation: sql<{
          at: string;
          to: string | null;
        } | null>`case when ${memberships.isActive} then null else (
          select json_build_object('at', l.created_at, 'to', l.metadata->>'transferredToName')
          from activity_logs l
          where l.tenant_id = ${memberships.tenantId} and l.entity_id = ${memberships.userId}
            and l.action in ('user.deactivated', 'user.removed')
          order by l.created_at desc limit 1
        ) end`,
        assignedProspectCount: sql<number>`coalesce(${assignedCounts.count}, 0)`,
        activeProspectCount: sql<number>`coalesce(${assignedCounts.open}, 0)`,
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
