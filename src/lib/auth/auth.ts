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
 */
export const auth = betterAuth({
  appName: "CRM",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "pg",
    usePlural: true,
    schema: { users, sessions, accounts, verifications },
  }),
  user: {
    additionalFields: {
      // Exposed on `session.user` so the app shell can force the change; never client-writable.
      mustChangePassword: { type: "boolean", required: true, input: false, defaultValue: false },
    },
  },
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
    // Defense in depth for the proxy rule: sign-up over HTTP is rejected inside Better Auth too.
    // Server-side `auth.api.signUpEmail` (user management, seed, tenant:create) has no `ctx.request`.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path.startsWith("/sign-up") && ctx.request) {
        throw new APIError("NOT_FOUND", { message: "Sign-up is disabled" });
      }
    }),
  },
  plugins: [nextCookies()],
});

export type AuthSession = typeof auth.$Infer.Session;
export type AuthUser = AuthSession["user"];
