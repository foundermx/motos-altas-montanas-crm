import "server-only";

import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { after } from "next/server";

import { db, type DbExecutor } from "@/db/client";
import { memberships, type MembershipRole } from "@/db/schema/memberships";
import { notifications } from "@/db/schema/notifications";
import { ROLE_PERMISSIONS, type Permission } from "@/lib/permissions/permissions";
import { ROLES } from "@/lib/permissions/roles";

import { pushPublicKey, sendPush } from "./push";

/** Known notification kinds (the column is free text so new kinds need no migration). */
export type NotificationKind =
  | "follow_ups_due_today"
  | "follow_ups_overdue"
  | "team_overdue_digest"
  | "exception_requested"
  | "exception_approved"
  | "exception_rejected"
  | "phone_change_requested"
  | "phone_change_approved"
  | "phone_change_rejected"
  | "duplicate_requested"
  | "duplicate_approved"
  | "duplicate_rejected"
  | "stale_lead"
  | "follow_up_reminder"
  | "follow_up_due_soon";

export type NewNotification = {
  userId: string;
  kind: NotificationKind;
  title: string;
  body?: string | null;
  href?: string | null;
  /** Same key for the same user ⇒ inserted once (idempotent jobs). */
  dedupeKey?: string | null;
};

/**
 * Inserts notifications for members of one tenant; duplicates by `dedupeKey` are skipped.
 * With `refreshBefore` (daily jobs), a notice with the same key created before that instant is
 * refreshed instead: new text, unread again, `createdAt = now`. A stable key therefore keeps one
 * notice per ongoing state (overdue follow-ups) and a second run on the same day changes nothing.
 * Returns the user id of each notification inserted or refreshed (one entry per row).
 * Those rows also go out as push notifications once the response is sent (`sendPush`).
 */
export async function notify(
  executor: DbExecutor,
  tenantId: string,
  items: NewNotification[],
  opts: { refreshBefore?: Date; now?: Date } = {},
): Promise<string[]> {
  if (items.length === 0) return [];
  const insert = executor.insert(notifications).values(
    items.map((n) => ({
      tenantId,
      userId: n.userId,
      kind: n.kind,
      title: n.title,
      body: n.body ?? null,
      href: n.href ?? null,
      dedupeKey: n.dedupeKey ?? null,
      createdAt: opts.now,
    })),
  );
  const target = [notifications.tenantId, notifications.userId, notifications.dedupeKey];
  const written = await (
    opts.refreshBefore
      ? insert.onConflictDoUpdate({
          target,
          set: {
            kind: sql`excluded.kind`,
            title: sql`excluded.title`,
            body: sql`excluded.body`,
            href: sql`excluded.href`,
            createdAt: sql`excluded.created_at`,
            readAt: null,
          },
          setWhere: lt(notifications.createdAt, opts.refreshBefore),
        })
      : insert.onConflictDoNothing({ target })
  ).returning({ id: notifications.id, userId: notifications.userId });
  if (written.length > 0 && pushPublicKey()) {
    const ids = written.map((r) => r.id);
    after(() => sendPush(ids));
  }
  return written.map((r) => r.userId);
}

/** Roles holding a permission, derived from the matrix (never hardcoded role names). */
export function rolesWithPermission(permission: Permission): MembershipRole[] {
  return ROLES.filter((role) => ROLE_PERMISSIONS[role].includes(permission));
}

/** Active members of a tenant holding `permission`, optionally restricted to a branch. */
export async function membersWithPermission(
  tenantId: string,
  permission: Permission,
  opts: { branchId?: string | null; executor?: DbExecutor } = {},
): Promise<{ userId: string; role: MembershipRole; branchId: string | null }[]> {
  const roles = rolesWithPermission(permission);
  if (roles.length === 0) return [];
  return (opts.executor ?? db)
    .select({ userId: memberships.userId, role: memberships.role, branchId: memberships.branchId })
    .from(memberships)
    .where(
      and(
        eq(memberships.tenantId, tenantId),
        eq(memberships.isActive, true),
        inArray(memberships.role, roles),
        opts.branchId ? eq(memberships.branchId, opts.branchId) : undefined,
      ),
    );
}
