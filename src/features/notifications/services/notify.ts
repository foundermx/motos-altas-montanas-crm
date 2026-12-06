import "server-only";

import { and, eq, inArray } from "drizzle-orm";

import { db, type DbExecutor } from "@/db/client";
import { memberships, type MembershipRole } from "@/db/schema/memberships";
import { notifications } from "@/db/schema/notifications";
import { ROLE_PERMISSIONS, type Permission } from "@/lib/permissions/permissions";
import { ROLES } from "@/lib/permissions/roles";

/** Known notification kinds (the column is free text so new kinds need no migration). */
export type NotificationKind =
  | "follow_ups_due_today"
  | "follow_ups_overdue"
  | "team_overdue_digest"
  | "exception_requested"
  | "exception_approved"
  | "exception_rejected"
  | "stale_lead";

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
 * Returns the user id of each notification actually inserted (one entry per new row).
 */
export async function notify(
  executor: DbExecutor,
  tenantId: string,
  items: NewNotification[],
): Promise<string[]> {
  if (items.length === 0) return [];
  const inserted = await executor
    .insert(notifications)
    .values(
      items.map((n) => ({
        tenantId,
        userId: n.userId,
        kind: n.kind,
        title: n.title,
        body: n.body ?? null,
        href: n.href ?? null,
        dedupeKey: n.dedupeKey ?? null,
      })),
    )
    .onConflictDoNothing({
      target: [notifications.tenantId, notifications.userId, notifications.dedupeKey],
    })
    .returning({ userId: notifications.userId });
  return inserted.map((r) => r.userId);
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
