import "server-only";

import { and, asc, desc, eq, sql, isNull } from "drizzle-orm";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { branches, type Branch } from "@/db/schema/branches";
import { memberships } from "@/db/schema/memberships";
import { prospects } from "@/db/schema/prospects";
import { AppError } from "@/lib/errors/app-error";
import { assertCan } from "@/lib/permissions/can";
import type { Role } from "@/lib/permissions/roles";
import { getDataScope } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";

export type BranchListItem = Branch & { memberCount: number; prospectCount: number };

/**
 * Branches the actor may see: tenant-wide roles see all; a branch manager sees only theirs.
 * Sellers have no `branches:view` permission (their branch comes from the tenant context).
 */
export async function listBranches(
  ctx: TenantContext,
  opts: { includeInactive?: boolean } = {},
): Promise<BranchListItem[]> {
  assertCan(ctx, "branches:view");
  const scope = getDataScope(ctx);

  const conditions = [eq(branches.tenantId, ctx.tenantId)];
  if (scope.kind !== "tenant") conditions.push(eq(branches.id, scope.branchId ?? ""));
  if (!opts.includeInactive) conditions.push(eq(branches.isActive, true));

  const memberCounts = db
    .select({
      branchId: memberships.branchId,
      count: sql<number>`count(*)::int`.as("member_count"),
    })
    .from(memberships)
    .where(and(eq(memberships.tenantId, ctx.tenantId), eq(memberships.isActive, true)))
    .groupBy(memberships.branchId)
    .as("mc");
  const prospectCounts = db
    .select({
      branchId: prospects.branchId,
      count: sql<number>`count(*)::int`.as("prospect_count"),
    })
    .from(prospects)
    .where(and(eq(prospects.tenantId, ctx.tenantId), sql`${prospects.deletedAt} is null`))
    .groupBy(prospects.branchId)
    .as("pc");

  const rows = await db
    .select({
      branch: branches,
      memberCount: sql<number>`coalesce(${memberCounts.count}, 0)`,
      prospectCount: sql<number>`coalesce(${prospectCounts.count}, 0)`,
    })
    .from(branches)
    .leftJoin(memberCounts, eq(memberCounts.branchId, branches.id))
    .leftJoin(prospectCounts, eq(prospectCounts.branchId, branches.id))
    .where(and(...conditions))
    .orderBy(asc(branches.name));

  return rows.map((r) => ({
    ...r.branch,
    memberCount: r.memberCount,
    prospectCount: r.prospectCount,
  }));
}

export type BranchOption = { id: string; name: string };

/** Active branches selectable by the actor (filters, forms). Never wider than the actor's scope. */
export async function getBranchOptions(ctx: TenantContext): Promise<BranchOption[]> {
  const scope = getDataScope(ctx);
  const conditions = [eq(branches.tenantId, ctx.tenantId), eq(branches.isActive, true)];
  if (scope.kind !== "tenant") {
    if (!scope.branchId) return [];
    conditions.push(eq(branches.id, scope.branchId));
  }
  return db
    .select({ id: branches.id, name: branches.name })
    .from(branches)
    .where(and(...conditions))
    .orderBy(asc(branches.name));
}

/** Loads a branch of the current tenant or throws NOT_FOUND. */
export async function getBranchOrThrow(ctx: TenantContext, id: string): Promise<Branch> {
  const row = await db.query.branches.findFirst({
    where: and(eq(branches.id, id), eq(branches.tenantId, ctx.tenantId)),
  });
  if (!row) throw AppError.notFound("Sucursal");
  return row;
}

export type BranchMember = {
  userId: string;
  name: string;
  email: string;
  image: string | null;
  role: Role;
  isActive: boolean;
  assignedProspectCount: number;
};

/**
 * Active + inactive (never dismissed) members assigned to one branch, for the branch detail page. The branch
 * itself must already have been loaded through `getBranchOrThrow` (tenant check) and the
 * caller's scope verified with `canAccessBranch`.
 */
export async function listBranchMembers(
  ctx: TenantContext,
  branchId: string,
): Promise<BranchMember[]> {
  const assignedCounts = db
    .select({
      userId: prospects.assignedUserId,
      count: sql<number>`count(*)::int`.as("assigned_count"),
    })
    .from(prospects)
    .where(
      and(
        eq(prospects.tenantId, ctx.tenantId),
        eq(prospects.branchId, branchId),
        sql`${prospects.deletedAt} is null`,
      ),
    )
    .groupBy(prospects.assignedUserId)
    .as("ac");

  return db
    .select({
      userId: memberships.userId,
      name: users.name,
      email: users.email,
      image: users.image,
      role: memberships.role,
      isActive: memberships.isActive,
      assignedProspectCount: sql<number>`coalesce(${assignedCounts.count}, 0)`,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .leftJoin(assignedCounts, eq(assignedCounts.userId, memberships.userId))
    .where(
      and(
        eq(memberships.tenantId, ctx.tenantId),
        eq(memberships.branchId, branchId),
        isNull(memberships.removedAt),
      ),
    )
    .orderBy(desc(memberships.isActive), asc(users.name));
}
