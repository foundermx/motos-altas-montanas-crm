import "server-only";

import { and, desc, eq, ne } from "drizzle-orm";

import { db } from "@/db/client";
import { notifications } from "@/db/schema/notifications";
import { countOverdueFollowUps } from "@/features/follow-ups/queries/count-overdue-follow-ups";
import type { TenantContext } from "@/lib/tenant/types";

import { OVERDUE_NOTICE_KIND, withLiveOverdue } from "../services/overdue-notice";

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

/**
 * The current user's latest notifications in the active tenant + unread count, both from the same
 * rows (`withLiveOverdue`). The overdue notice reflects the live count, so completing the last
 * overdue follow-up clears it right away instead of at the next daily run.
 */
export async function listMyNotifications(
  ctx: TenantContext,
): Promise<{ items: NotificationItem[]; unread: number }> {
  const mine = and(eq(notifications.tenantId, ctx.tenantId), eq(notifications.userId, ctx.userId));
  const columns = {
    id: notifications.id,
    kind: notifications.kind,
    title: notifications.title,
    body: notifications.body,
    href: notifications.href,
    readAt: notifications.readAt,
    createdAt: notifications.createdAt,
  };
  const [others, [notice], overdue] = await Promise.all([
    db
      .select(columns)
      .from(notifications)
      .where(and(mine, ne(notifications.kind, OVERDUE_NOTICE_KIND)))
      .orderBy(desc(notifications.createdAt))
      .limit(RECENT_LIMIT),
    db
      .select(columns)
      .from(notifications)
      .where(and(mine, eq(notifications.kind, OVERDUE_NOTICE_KIND)))
      .orderBy(desc(notifications.createdAt))
      .limit(1),
    countOverdueFollowUps(ctx, ctx.userId),
  ]);
  return withLiveOverdue(others, notice ?? null, overdue, RECENT_LIMIT);
}
