import "server-only";

import { and, eq, inArray } from "drizzle-orm";

import { db, type DbExecutor } from "@/db/client";
import { users } from "@/db/schema/auth";
import { memberships } from "@/db/schema/memberships";
import type { TenantContext } from "@/lib/tenant/types";

/**
 * Display names of tenant members by user id (for audit labels such as "assigned from X to Y").
 * Restricted to memberships of the current tenant (active or not) so no foreign user is ever read.
 */
export async function getMemberNames(
  ctx: TenantContext,
  userIds: (string | null | undefined)[],
  executor: DbExecutor = db,
): Promise<Map<string, string>> {
  const ids = Array.from(new Set(userIds.filter((id): id is string => Boolean(id))));
  if (ids.length === 0) return new Map();
  const rows = await executor
    .select({ id: users.id, name: users.name })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.tenantId, ctx.tenantId), inArray(memberships.userId, ids)));
  return new Map(rows.map((r) => [r.id, r.name]));
}
