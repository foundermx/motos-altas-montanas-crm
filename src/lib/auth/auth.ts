import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins/email-otp";

import { db } from "@/db/client";
import { accounts, sessions, users, verifications } from "@/db/schema/auth";
import { env } from "@/lib/env";

import { HTTP_BLOCKED_AUTH_PATHS } from "./blocked-paths";
import { refuseInactiveMember } from "./membership-gate";
import {
  PASSWORD_RESET_CODE_LENGTH,
  PASSWORD_RESET_CODE_TTL_SECONDS,
  PASSWORD_RESET_MAX_ATTEMPTS,
} from "./password-reset";
import { sendPasswordResetEmail } from "./password-reset-email";

/**
 * Better Auth = identity only (who is this user?).
 * Tenancy, roles and permissions live in the CRM domain (`memberships`), never here. The one
 * exception is a gate: no session opens without an active membership (`membership-gate.ts`).
 *
 * Self sign-up is not a product feature: users are created by tenant admins through
 * `features/users`, which calls `auth.api.signUpEmail` server-side. The public
 * `/api/auth/sign-up/*` endpoint is blocked in `src/proxy.ts`.
 *
 * Identity edits go through validated, audited Server Actions (`features/profile` for the own
 * name, `features/users` for admins), so the self-service `/update-user` endpoint is blocked too:
 * it would let any member bypass that validation or point `image` at an arbitrary URL that other
 * users' browsers load, outside Zod and the audit log.
 *
 * Forgotten passwords: the `emailOTP` plugin emails a one-time code ("forget-password" type
 * only). It is driven server-side by `features/auth/actions/*`; its HTTP endpoints stay blocked
 * (see `blocked-paths.ts`).
 */

/**
 * Every Vercel preview deployment gets a unique URL, so Better Auth's `baseURL` (and the origins
 * it accepts) must match the deployment being viewed or sign-in fails the origin check. On preview
 * we derive it from `VERCEL_URL`; production and local use the fixed `BETTER_AUTH_URL`.
 */
export function resolveAuthBaseURL(cfg: {
  vercelEnv?: string;
  vercelUrl?: string;
  betterAuthUrl: string;
}): string {
  if (cfg.vercelEnv === "preview" && cfg.vercelUrl) return `https://${cfg.vercelUrl}`;
  return cfg.betterAuthUrl;
}

export const auth = betterAuth({
  appName: "CRM",
  baseURL: resolveAuthBaseURL({
    vercelEnv: env.VERCEL_ENV,
    vercelUrl: env.VERCEL_URL,
    betterAuthUrl: env.BETTER_AUTH_URL,
  }),
  // Preview deployments are reachable through several *.vercel.app aliases; trust them so sign-in
  // works from any of a PR's preview URLs. Production keeps the default (only its own origin).
  trustedOrigins: env.VERCEL_ENV === "preview" ? ["https://*.vercel.app"] : undefined,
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
    // A reset with an emailed code signs the account out of every device.
    revokeSessionsOnPasswordReset: true,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // refresh once a day
    // No cookie cache: every request validates the session row, so administrative revocation
    // (deactivation, password reset) takes effect immediately instead of after the cache TTL.
    cookieCache: { enabled: false },
  },
  // A deactivated member never gets a session, whatever the sign-in route.
  databaseHooks: { session: { create: { before: refuseInactiveMember } } },
  hooks: {
    // Defense in depth for the proxy rule: sign-up (and self-service profile edits) over HTTP are
    // rejected inside Better Auth too. Server-side calls (`auth.api.signUpEmail` from user
    // management, seed, tenant:create) have no `ctx.request` and pass.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.request && HTTP_BLOCKED_AUTH_PATHS.some((p) => ctx.path.startsWith(p))) {
        throw new APIError("NOT_FOUND", { message: "Not found" });
      }
    }),
  },
  plugins: [
    emailOTP({
      otpLength: PASSWORD_RESET_CODE_LENGTH,
      expiresIn: PASSWORD_RESET_CODE_TTL_SECONDS,
      allowedAttempts: PASSWORD_RESET_MAX_ATTEMPTS,
      // Never create users from an email code (users are created by tenant admins only).
      disableSignUp: true,
      async sendVerificationOTP({ email, otp, type }) {
        // Only password reset is a product flow; other OTP types are never emailed.
        if (type !== "forget-password") return;
        await sendPasswordResetEmail(email, otp);
      },
    }),
    // Must stay last so cookies set by the other plugins reach the response.
    nextCookies(),
  ],
});

export type AuthSession = typeof auth.$Infer.Session;
export type AuthUser = AuthSession["user"];
