import "server-only";

import { and, eq, ne, sql } from "drizzle-orm";

import { db, type DbExecutor } from "@/db/client";
import { memberships } from "@/db/schema/memberships";
import { AppError } from "@/lib/errors/app-error";
import type { TenantContext } from "@/lib/tenant/types";

/**
 * Identity (users/accounts) is global, memberships are per tenant. A tenant may only mutate
 * identity-level data (password, display name) or attach an existing identity when that
 * identity has NO memberships in other tenants — otherwise tenant B could take over an
 * account that also belongs to tenant A. Cross-tenant identities are managed by the person
 * themselves (or, later, by a platform admin / invitation flow).
 */
export async function countForeignMemberships(
  ctx: TenantContext,
  userId: string,
  executor: DbExecutor = db,
): Promise<number> {
  const [row] = await executor
    .select({ count: sql<number>`count(*)::int` })
    .from(memberships)
    .where(and(eq(memberships.userId, userId), ne(memberships.tenantId, ctx.tenantId)));
  return row?.count ?? 0;
}

export async function isIdentityOwnedByTenant(
  ctx: TenantContext,
  userId: string,
  executor: DbExecutor = db,
): Promise<boolean> {
  return (await countForeignMemberships(ctx, userId, executor)) === 0;
}

export async function assertIdentityOwnedByTenant(
  ctx: TenantContext,
  userId: string,
  executor: DbExecutor = db,
): Promise<void> {
  if (!(await isIdentityOwnedByTenant(ctx, userId, executor))) {
    throw AppError.businessRule(
      "Este usuario también pertenece a otra organización; solo él puede cambiar sus datos de acceso.",
    );
  }
}
