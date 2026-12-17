import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";

import { auth } from "./auth";

/** A password typed by someone else is temporary: the member must replace it on next sign-in. */
export async function markPasswordTemporary(userId: string, temporary: boolean): Promise<void> {
  await db.update(users).set({ mustChangePassword: temporary }).where(eq(users.id, userId));
}

/**
 * Admin-driven password set (no current-password check). Uses Better Auth's internal
 * adapter so the hash format stays consistent with sign-in. Callers MUST authorize first.
 * The member has to change it on their next sign-in (`markPasswordTemporary`), unless it is
 * their own (an admin resetting their own password).
 */
export async function setUserPassword(
  userId: string,
  newPassword: string,
  { temporary = true }: { temporary?: boolean } = {},
): Promise<void> {
  const ctx = await auth.$context;
  const hash = await ctx.password.hash(newPassword);
  await ctx.internalAdapter.updatePassword(userId, hash);
  await markPasswordTemporary(userId, temporary);
}
