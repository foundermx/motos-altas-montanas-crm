import { createHash, randomBytes } from "node:crypto";

/** An invitation lets someone set their own first password; single use. */
export const INVITE_TTL_HOURS = 72;
const PREFIX = "invite:";

export function newInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Only the hash is stored: reading the database gives nobody a working link. */
export function inviteIdentifier(token: string): string {
  return `${PREFIX}${createHash("sha256").update(token).digest("hex")}`;
}
export const INVITE_IDENTIFIER_LIKE = `${PREFIX}%`;

export function isInviteToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
}
