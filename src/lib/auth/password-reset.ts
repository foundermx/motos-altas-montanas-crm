/**
 * Self-service password reset with an emailed one-time code (Better Auth `emailOTP` plugin).
 * Plain constants: shared by the auth config, the server actions and the login dialog.
 */
export const PASSWORD_RESET_CODE_LENGTH = 6;
/** Lifetime of a code. */
export const PASSWORD_RESET_CODE_TTL_SECONDS = 10 * 60;
/** Wrong guesses allowed per code before it is burned and a new one must be requested. */
export const PASSWORD_RESET_MAX_ATTEMPTS = 3;
/** Minimum time between two emails to the same address (resend button + server check). */
export const PASSWORD_RESET_RESEND_COOLDOWN_SECONDS = 60;

/** Key under which Better Auth stores the code in `verifications.identifier`. */
export function passwordResetIdentifier(email: string): string {
  return `forget-password-otp-${email.toLowerCase()}`;
}
