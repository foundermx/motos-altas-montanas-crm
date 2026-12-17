import "server-only";

import { and, asc, eq, inArray, or, type SQL } from "drizzle-orm";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { memberships } from "@/db/schema/memberships";
import { AppError } from "@/lib/errors/app-error";
import { getDataScope } from "@/lib/permissions/scope";
import type { Role } from "@/lib/permissions/roles";
import type { TenantContext } from "@/lib/tenant/types";

export type UserOption = {
  id: string;
  name: string;
  email: string;
  role: Role;
  branchId: string | null;
};

const TENANT_WIDE_ROLES: Role[] = ["admin", "general_manager"];

/**
 * Members who can be assigned prospects/follow-ups by the actor, within scope:
 *  - tenant scope: every active member (when `branchId` is given: that branch's members + tenant-wide roles)
 *  - branch scope: active members of the actor's branch
 *  - own scope (seller): only themselves
 * `sellersOnly`: prospects are only ever given to sellers (managers are never "vendedor").
 */
export async function getAssignableUsers(
  ctx: TenantContext,
  branchId?: string | null,
  { sellersOnly = false }: { sellersOnly?: boolean } = {},
): Promise<UserOption[]> {
  const scope = getDataScope(ctx);
  const conditions: (SQL | undefined)[] = [
    eq(memberships.tenantId, ctx.tenantId),
    eq(memberships.isActive, true),
    sellersOnly ? eq(memberships.role, "seller") : undefined,
  ];

  if (scope.kind === "own") {
    conditions.push(eq(memberships.userId, scope.userId));
  } else if (scope.kind === "branch") {
    conditions.push(eq(memberships.branchId, scope.branchId));
  } else if (branchId) {
    conditions.push(
      or(eq(memberships.branchId, branchId), inArray(memberships.role, TENANT_WIDE_ROLES)),
    );
  }

  return db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: memberships.role,
      branchId: memberships.branchId,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(...conditions))
    .orderBy(asc(users.name));
}

/** All active members visible to the actor (for filters such as "vendedor"). Same scope rules as above. */
export async function getUserOptions(ctx: TenantContext): Promise<UserOption[]> {
  return getAssignableUsers(ctx);
}

/** Sellers the actor may see: the "Vendedor" pickers and filters (prospects, pipeline, dashboard). */
export async function getSellerOptions(ctx: TenantContext): Promise<UserOption[]> {
  return getAssignableUsers(ctx, undefined, { sellersOnly: true });
}

/** Validates that a user is an active member the actor may assign to (throws VALIDATION otherwise). */
export async function assertAssignable(
  ctx: TenantContext,
  userId: string,
  branchId?: string | null,
  opts?: { sellersOnly?: boolean },
): Promise<UserOption> {
  const options = await getAssignableUsers(ctx, branchId, opts);
  const found = options.find((u) => u.id === userId);
  if (!found) {
    throw AppError.validation("Responsable inválido", {
      assignedUserId: ["No puedes asignar a este usuario"],
    });
  }
  return found;
}
