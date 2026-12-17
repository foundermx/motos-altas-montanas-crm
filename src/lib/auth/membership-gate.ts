import "server-only";

import { and, eq } from "drizzle-orm";
import { APIError } from "better-auth/api";

import { db } from "@/db/client";
import { memberships } from "@/db/schema/memberships";
import { tenants } from "@/db/schema/tenants";

export const INACTIVE_MEMBER_CODE = "INACTIVE_MEMBERSHIP";
export const INACTIVE_MEMBER_MESSAGE =
  "Tu acceso está desactivado. Si es un error, pide a un supervisor o a un administrador que lo reactive.";

/**
 * Better Auth `session.create.before`: no session for someone without an active membership in an
 * active tenant (same rule as `resolveTenantContext`), so a deactivated member cannot sign in
 * through the form nor the raw HTTP endpoint. Deactivating also revokes the sessions already open.
 * It runs after the password check: the message reveals nothing to whoever lacks the password.
 */
export async function refuseInactiveMember(session: { userId: string }): Promise<void> {
  const [active] = await db
    .select({ id: memberships.id })
    .from(memberships)
    .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
    .where(
      and(
        eq(memberships.userId, session.userId),
        eq(memberships.isActive, true),
        eq(tenants.isActive, true),
      ),
    )
    .limit(1);
  if (!active) {
    throw new APIError("FORBIDDEN", {
      code: INACTIVE_MEMBER_CODE,
      message: INACTIVE_MEMBER_MESSAGE,
    });
  }
}
