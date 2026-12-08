/**
 * Better Auth endpoints that must not be reachable over HTTP (server-side `auth.api.*` still
 * works). Shared by `auth.ts` (before hook) and `proxy.ts` (first line of defense).
 *
 *  - `/sign-up`, `/update-user`: users and identity edits go through validated, audited actions.
 *  - Password reset runs only through `features/auth/actions/*-password-reset*`, which add the
 *    active-membership check and the resend cooldown. The raw emailOTP endpoints (including the
 *    passwordless `/sign-in/email-otp`) and the link-based reset are never exposed.
 */
export const HTTP_BLOCKED_AUTH_PATHS = [
  "/sign-up",
  "/update-user",
  "/email-otp",
  "/sign-in/email-otp",
  "/forget-password",
  "/request-password-reset",
  "/reset-password",
] as const;
