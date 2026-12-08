import "server-only";

import { and, eq, gt, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { users, verifications } from "@/db/schema/auth";
import { memberships } from "@/db/schema/memberships";
import { tenants } from "@/db/schema/tenants";
import {
  PASSWORD_RESET_CODE_TTL_SECONDS,
  PASSWORD_RESET_RESEND_COOLDOWN_SECONDS,
  passwordResetIdentifier,
} from "@/lib/auth/password-reset";

export type ResetEligibleUser = {
  userId: string;
  name: string;
  memberships: { membershipId: string; tenantId: string; branchId: string | null }[];
};

/**
 * The user behind `email` if they could actually use a new password: at least one active
 * membership in an active tenant (same rule as `getTenantContext`). Deactivated people get no
 * code. Identity lookup is global on purpose: there is no tenant before signing in.
 */
export async function findResetEligibleUser(email: string): Promise<ResetEligibleUser | null> {
  const rows = await db
    .select({
      userId: users.id,
      name: users.name,
      membershipId: memberships.id,
      tenantId: memberships.tenantId,
      branchId: memberships.branchId,
    })
    .from(users)
    .innerJoin(memberships, eq(memberships.userId, users.id))
    .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
    .where(and(eq(users.email, email), eq(memberships.isActive, true), eq(tenants.isActive, true)));

  const first = rows[0];
  if (!first) return null;
  return {
    userId: first.userId,
    name: first.name,
    memberships: rows.map((r) => ({
      membershipId: r.membershipId,
      tenantId: r.tenantId,
      branchId: r.branchId,
    })),
  };
}

/**
 * True when a code for `email` was issued less than the cooldown ago. Measured from
 * `expires_at` (issue time + TTL), which Better Auth keeps when it rewrites the row after a
 * wrong guess, unlike `created_at`.
 */
export async function wasResetCodeSentRecently(email: string): Promise<boolean> {
  const freshFor = PASSWORD_RESET_CODE_TTL_SECONDS - PASSWORD_RESET_RESEND_COOLDOWN_SECONDS;
  const [row] = await db
    .select({ id: verifications.id })
    .from(verifications)
    .where(
      and(
        eq(verifications.identifier, passwordResetIdentifier(email)),
        gt(verifications.expiresAt, sql`now() + make_interval(secs => ${freshFor})`),
      ),
    )
    .limit(1);
  return Boolean(row);
}
