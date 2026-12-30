import "server-only";

import { and, asc, eq, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { db } from "@/db/client";
import { branches } from "@/db/schema/branches";
import { sessions, users } from "@/db/schema/auth";
import { memberships } from "@/db/schema/memberships";
import { tenants } from "@/db/schema/tenants";
import { getSession } from "@/lib/auth/get-session";
import { loginPath, NEXT_PATH_HEADER } from "@/lib/auth/next-path";
import {
  SESSION_TOUCH_INTERVAL_MS,
  sessionIdleVerdict,
  tenantSessionIdleMinutes,
} from "@/lib/auth/session-idle";
import { AppError } from "@/lib/errors/app-error";

import { readActiveTenantCookie } from "./active-tenant-cookie";
import type { TenantContext, TenantMembershipSummary } from "./types";

/**
 * Resolves the trusted tenant context for the current request.
 *
 * Returns:
 *  - `{ status: "unauthenticated" }` when there is no session
 *  - `{ status: "no-membership" }` when the user has no active membership in an active tenant
 *  - `{ status: "ok", ctx }` otherwise
 *
 * The active tenant is chosen from the `crm_active_tenant` cookie ONLY if it matches one of
 * the user's active memberships; otherwise the first membership wins. A client can never
 * pick a tenant they are not a member of.
 */
export const resolveTenantContext = cache(
  async (): Promise<
    | { status: "unauthenticated" }
    | { status: "no-membership"; user: TenantContext["user"] }
    | { status: "ok"; ctx: TenantContext }
  > => {
    const session = await getSession();
    if (!session) return { status: "unauthenticated" };

    const user = {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      image: session.user.image ?? null,
      mustChangePassword: false,
    };

    const rows = await db
      .select({
        mustChangePassword: users.mustChangePassword,
        membershipId: memberships.id,
        lastSeenAt: memberships.lastSeenAt,
        role: memberships.role,
        branchId: memberships.branchId,
        branchName: branches.name,
        tenantId: tenants.id,
        tenantName: tenants.name,
        tenantSlug: tenants.slug,
        tenantSettings: tenants.settings,
      })
      .from(memberships)
      .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
      .innerJoin(users, eq(users.id, memberships.userId))
      .leftJoin(branches, eq(branches.id, memberships.branchId))
      .where(
        and(
          eq(memberships.userId, user.id),
          eq(memberships.isActive, true),
          eq(tenants.isActive, true),
        ),
      )
      .orderBy(asc(memberships.createdAt));

    if (rows.length === 0) return { status: "no-membership", user };

    const requested = await readActiveTenantCookie();
    const active = rows.find((r) => r.tenantId === requested) ?? rows[0]!;

    // Inactivity timeout of the active tenant: an idle session is deleted (signed out).
    const [sessionRow] = await db
      .select({ lastActiveAt: sessions.lastActiveAt })
      .from(sessions)
      .where(eq(sessions.id, session.session.id))
      .limit(1);
    if (sessionRow) {
      const now = new Date();
      const verdict = sessionIdleVerdict(
        sessionRow.lastActiveAt,
        tenantSessionIdleMinutes(active.tenantSettings),
        now,
      );
      if (verdict === "expired") {
        await db.delete(sessions).where(eq(sessions.id, session.session.id));
        return { status: "unauthenticated" };
      }
      // "Último acceso" has its own clock: right after signing in the session is still fresh, and
      // someone who signs in, looks and leaves came in too.
      const seen = active.lastSeenAt?.getTime() ?? 0;
      if (verdict === "touch" || now.getTime() - seen > SESSION_TOUCH_INTERVAL_MS) {
        await Promise.all([
          db.update(sessions).set({ lastActiveAt: now }).where(eq(sessions.id, session.session.id)),
          db
            .update(memberships)
            // The member's data did not change: `updatedAt` stays.
            .set({ lastSeenAt: now, updatedAt: sql`${memberships.updatedAt}` })
            .where(eq(memberships.id, active.membershipId)),
        ]);
      }
    }

    const summaries: TenantMembershipSummary[] = rows.map((r) => ({
      membershipId: r.membershipId,
      tenantId: r.tenantId,
      tenantName: r.tenantName,
      tenantSlug: r.tenantSlug,
      role: r.role,
    }));

    return {
      status: "ok",
      ctx: {
        userId: user.id,
        user: { ...user, mustChangePassword: active.mustChangePassword },
        tenantId: active.tenantId,
        tenant: {
          id: active.tenantId,
          name: active.tenantName,
          slug: active.tenantSlug,
          settings: active.tenantSettings,
        },
        membershipId: active.membershipId,
        role: active.role,
        branchId: active.branchId,
        branchName: active.branchName,
        memberships: summaries,
      },
    };
  },
);

/** For Server Actions / data functions: throws typed AppErrors. */
export async function requireTenantContext(): Promise<TenantContext> {
  const result = await resolveTenantContext();
  if (result.status === "unauthenticated") throw AppError.unauthenticated();
  if (result.status === "no-membership") {
    throw AppError.forbidden("Tu usuario no pertenece a ninguna organización activa");
  }
  return result.ctx;
}

/** For pages/layouts: redirects instead of throwing (to the login, then back to this page). */
export async function requireTenantContextOrRedirect(): Promise<TenantContext> {
  const result = await resolveTenantContext();
  if (result.status === "unauthenticated") {
    redirect(loginPath((await headers()).get(NEXT_PATH_HEADER)));
  }
  if (result.status === "no-membership") redirect("/no-access");
  return result.ctx;
}
