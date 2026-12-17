import "server-only";

import { and, desc, eq, isNull, sql } from "drizzle-orm";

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
 * The current user's latest notifications in the active tenant + unread count. The overdue
 * notice reflects the live count (`withLiveOverdue`), so completing the last overdue follow-up
 * clears it right away instead of at the next daily run.
 */
export async function listMyNotifications(
  ctx: TenantContext,
): Promise<{ items: NotificationItem[]; unread: number }> {
  const mine = and(eq(notifications.tenantId, ctx.tenantId), eq(notifications.userId, ctx.userId));
  const isOverdue = sql`${notifications.kind} = ${OVERDUE_NOTICE_KIND}`;
  const [items, [unread], overdue] = await Promise.all([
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
      .select({
        others: sql<number>`count(*) filter (where not ${isOverdue})::int`,
        overdue: sql<number>`count(*) filter (where ${isOverdue})::int`,
      })
      .from(notifications)
      .where(and(mine, isNull(notifications.readAt))),
    countOverdueFollowUps(ctx, ctx.userId),
  ]);
  return withLiveOverdue(items, unread ?? { others: 0, overdue: 0 }, overdue);
}
