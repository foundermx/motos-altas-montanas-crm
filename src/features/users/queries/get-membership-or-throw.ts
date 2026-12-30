import "server-only";

import { and, eq, isNull, sql } from "drizzle-orm";

import { db, type DbExecutor } from "@/db/client";
import { users } from "@/db/schema/auth";
import { branches } from "@/db/schema/branches";
import { memberships } from "@/db/schema/memberships";
import { AppError } from "@/lib/errors/app-error";
import { getDataScope } from "@/lib/permissions/scope";
import type { Role } from "@/lib/permissions/roles";
import type { TenantContext } from "@/lib/tenant/types";

export type MembershipDetail = {
  id: string;
  tenantId: string;
  userId: string;
  role: Role;
  branchId: string | null;
  branchName: string | null;
  isActive: boolean;
  whatsappPhone: string | null;
  /** Dismissed: only their own page (reached from the activity log) still loads them. */
  removedAt: Date | null;
  createdAt: Date;
  name: string;
  email: string;
  image: string | null;
};

/**
 * Loads a membership of the current tenant, joined with its user and branch, or throws
 * NOT_FOUND. Branch-scoped actors only "see" members of their own branch (out of scope ⇒
 * NOT_FOUND, never FORBIDDEN, so existence is not leaked). A dismissed member is NOT_FOUND too,
 * so no action reaches them, unless `includeRemoved` (read-only page).
 */
export async function getMembershipOrThrow(
  ctx: TenantContext,
  id: string,
  { includeRemoved = false }: { includeRemoved?: boolean } = {},
): Promise<MembershipDetail> {
  const [row] = await db
    .select({
      id: memberships.id,
      tenantId: memberships.tenantId,
      userId: memberships.userId,
      role: memberships.role,
      branchId: memberships.branchId,
      branchName: branches.name,
      isActive: memberships.isActive,
      whatsappPhone: memberships.whatsappPhone,
      removedAt: memberships.removedAt,
      createdAt: memberships.createdAt,
      name: users.name,
      email: users.email,
      image: users.image,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .leftJoin(branches, eq(branches.id, memberships.branchId))
    .where(
      and(
        eq(memberships.id, id),
        eq(memberships.tenantId, ctx.tenantId),
        includeRemoved ? undefined : isNull(memberships.removedAt),
      ),
    )
    .limit(1);

  if (!row) throw AppError.notFound("Usuario");

  const scope = getDataScope(ctx);
  if (scope.kind === "branch" && row.branchId !== scope.branchId)
    throw AppError.notFound("Usuario");
  if (scope.kind === "own" && row.userId !== scope.userId) throw AppError.notFound("Usuario");

  return row;
}

/** Number of active admin memberships of the tenant (last-admin protection). */
export async function countActiveAdmins(
  ctx: TenantContext,
  executor: DbExecutor = db,
): Promise<number> {
  const [row] = await executor
    .select({ count: sql<number>`count(*)::int` })
    .from(memberships)
    .where(
      and(
        eq(memberships.tenantId, ctx.tenantId),
        eq(memberships.role, "admin"),
        eq(memberships.isActive, true),
      ),
    );
  return row?.count ?? 0;
}

/** Membership of `userId` in the actor's tenant (activity log links carry the user id). */
export async function findMembershipIdByUserId(
  ctx: TenantContext,
  userId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ id: memberships.id })
    .from(memberships)
    .where(and(eq(memberships.userId, userId), eq(memberships.tenantId, ctx.tenantId)))
    .limit(1);
  return row?.id ?? null;
}
