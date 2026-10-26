import "server-only";

import { and, count, desc, eq, isNull } from "drizzle-orm";

import { db } from "@/db/client";
import { notifications } from "@/db/schema/notifications";
import type { TenantContext } from "@/lib/tenant/types";

export type NotificationItem = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  href: string | null;
  readAt: Date | null;
  createdAt: Date;
};

const RECENT_LIMIT = 20;

/** The current user's latest notifications in the active tenant + unread count. */
export async function listMyNotifications(
  ctx: TenantContext,
): Promise<{ items: NotificationItem[]; unread: number }> {
  const mine = and(eq(notifications.tenantId, ctx.tenantId), eq(notifications.userId, ctx.userId));
  const [items, [unreadRow]] = await Promise.all([
    db
      .select({
        id: notifications.id,
        kind: notifications.kind,
        title: notifications.title,
        body: notifications.body,
        href: notifications.href,
        readAt: notifications.readAt,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(mine)
      .orderBy(desc(notifications.createdAt))
      .limit(RECENT_LIMIT),
    db
      .select({ unread: count() })
      .from(notifications)
      .where(and(mine, isNull(notifications.readAt))),
  ]);
  return { items, unread: unreadRow?.unread ?? 0 };
}
