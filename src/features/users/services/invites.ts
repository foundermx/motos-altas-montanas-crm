import "server-only";

import { randomUUID } from "node:crypto";

import { addHours } from "date-fns";
import { and, eq, gt, like } from "drizzle-orm";

import { db, type DbExecutor } from "@/db/client";
import { users, verifications } from "@/db/schema/auth";
import { memberships } from "@/db/schema/memberships";
import { tenants } from "@/db/schema/tenants";
import { resolveAuthBaseURL } from "@/lib/auth/auth";
import { env } from "@/lib/env";

import {
  INVITE_IDENTIFIER_LIKE,
  INVITE_TTL_HOURS,
  inviteIdentifier,
  isInviteToken,
  newInviteToken,
} from "./invite-token";

export function appUrl(path: string): string {
  const base = resolveAuthBaseURL({
    vercelEnv: env.VERCEL_ENV,
    vercelUrl: env.VERCEL_URL,
    betterAuthUrl: env.BETTER_AUTH_URL,
  });
  return `${base}${path}`;
}

const invitesOf = (userId: string) =>
  and(eq(verifications.value, userId), like(verifications.identifier, INVITE_IDENTIFIER_LIKE));

/** New link for `userId`; the previous ones stop working. Callers MUST authorize first. */
export async function createInviteLink(userId: string): Promise<string> {
  const token = newInviteToken();
  await db.transaction(async (tx) => {
    await tx.delete(verifications).where(invitesOf(userId));
    await tx.insert(verifications).values({
      id: randomUUID(),
      identifier: inviteIdentifier(token),
      value: userId,
      expiresAt: addHours(new Date(), INVITE_TTL_HOURS),
    });
  });
  return appUrl(`/invite/${token}`);
}

export type Invite = { userId: string; name: string; email: string; tenantName: string };

/**
 * Who a link is for, while it is valid and its owner still has access somewhere. Reading it never
 * spends it: WhatsApp and mail scanners open links to preview them.
 */
export async function findInvite(token: unknown): Promise<Invite | null> {
  if (!isInviteToken(token)) return null;
  const [row] = await db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      tenantName: tenants.name,
    })
    .from(verifications)
    .innerJoin(users, eq(users.id, verifications.value))
    .innerJoin(memberships, eq(memberships.userId, users.id))
    .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
    .where(
      and(
        eq(verifications.identifier, inviteIdentifier(token)),
        gt(verifications.expiresAt, new Date()),
        eq(memberships.isActive, true),
        eq(tenants.isActive, true),
      ),
    )
    .limit(1);
  return row ?? null;
}

/** Spends the link. False when someone else (or a second click) already did. */
export async function consumeInvite(
  tx: DbExecutor,
  token: string,
  userId: string,
): Promise<boolean> {
  const spent = await tx
    .delete(verifications)
    .where(
      and(
        eq(verifications.identifier, inviteIdentifier(token)),
        eq(verifications.value, userId),
        gt(verifications.expiresAt, new Date()),
      ),
    )
    .returning({ id: verifications.id });
  return spent.length === 1;
}
