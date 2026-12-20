"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { auth } from "@/lib/auth/auth";

const signOutSchema = z.object({ reason: z.enum(["idle"]) });

/**
 * Closes the session. `{ reason: "idle" }` (from `IdleGuard`) lands on the login with a notice
 * explaining why; anything else (a form's FormData, no argument) is a normal sign out.
 */
export async function signOut(input?: unknown): Promise<void> {
  await auth.api.signOut({ headers: await headers() });
  const idle = signOutSchema.safeParse(input).success;
  redirect(idle ? "/login?reason=idle" : "/login");
}
