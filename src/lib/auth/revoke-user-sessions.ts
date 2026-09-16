import "server-only";

import { auth } from "./auth";

/**
 * Invalidates every session of a user (all devices). Used when a membership is deactivated
 * or a password is reset by an administrator. Callers MUST authorize first.
 *
 * Note: sessions are global to the identity, not to a tenant — a user who belongs to several
 * tenants is signed out everywhere and can sign in again into the tenants still active.
 */
export async function revokeUserSessions(userId: string): Promise<void> {
  const ctx = await auth.$context;
  await ctx.internalAdapter.deleteUserSessions(userId);
}
