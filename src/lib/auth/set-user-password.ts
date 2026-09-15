import "server-only";

import { auth } from "./auth";

/**
 * Admin-driven password set (no current-password check). Uses Better Auth's internal
 * adapter so the hash format stays consistent with sign-in. Callers MUST authorize first.
 */
export async function setUserPassword(userId: string, newPassword: string): Promise<void> {
  const ctx = await auth.$context;
  const hash = await ctx.password.hash(newPassword);
  await ctx.internalAdapter.updatePassword(userId, hash);
}
