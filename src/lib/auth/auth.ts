import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";

import { db } from "@/db/client";
import { accounts, sessions, users, verifications } from "@/db/schema/auth";
import { env } from "@/lib/env";

/**
 * Better Auth = identity only (who is this user?).
 * Tenancy, roles and permissions live in the CRM domain (`memberships`), never here.
 *
 * Self sign-up is not a product feature: users are created by tenant admins through
 * `features/users`, which calls `auth.api.signUpEmail` server-side. The public
 * `/api/auth/sign-up/*` endpoint is blocked in `src/proxy.ts`.
 *
 * Identity edits go through validated, audited Server Actions (`features/profile` for the own
 * name, `features/users` for admins), so the self-service `/update-user` endpoint is blocked too:
 * it would let any member bypass that validation or point `image` at an arbitrary URL that other
 * users' browsers load, outside Zod and the audit log.
 */

/** Better Auth endpoints that must not be reachable over HTTP (server-side `auth.api.*` still works). */
const HTTP_BLOCKED_PATHS = ["/sign-up", "/update-user"];
export const auth = betterAuth({
  appName: "CRM",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "pg",
    usePlural: true,
    schema: { users, sessions, accounts, verifications },
  }),
  emailAndPassword: {
    enabled: true,
    autoSignIn: false,
    minPasswordLength: 8,
    requireEmailVerification: false,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // refresh once a day
    // No cookie cache: every request validates the session row, so administrative revocation
    // (deactivation, password reset) takes effect immediately instead of after the cache TTL.
    cookieCache: { enabled: false },
  },
  hooks: {
    // Defense in depth for the proxy rule: sign-up (and self-service profile edits) over HTTP are
    // rejected inside Better Auth too. Server-side calls (`auth.api.signUpEmail` from user
    // management, seed, tenant:create) have no `ctx.request` and pass.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.request && HTTP_BLOCKED_PATHS.some((p) => ctx.path.startsWith(p))) {
        throw new APIError("NOT_FOUND", { message: "Not found" });
      }
    }),
  },
  plugins: [nextCookies()],
});

export type AuthSession = typeof auth.$Infer.Session;
export type AuthUser = AuthSession["user"];
