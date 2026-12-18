import "server-only";

import { startOfDay } from "date-fns";
import { and, desc, eq, ne } from "drizzle-orm";

import { db } from "@/db/client";
import { notifications } from "@/db/schema/notifications";
import { countOverdueFollowUps } from "@/features/follow-ups/queries/count-overdue-follow-ups";
import { listBlockedSellers } from "@/features/prospect-exceptions/queries/list-blocked-sellers";
import { can } from "@/lib/permissions/can";
import type { TenantContext } from "@/lib/tenant/types";
import { inZone, tenantTimeZone } from "@/lib/utils/time-zone";

import {
  expireSameDayNotices,
  OVERDUE_NOTICE_KIND,
  TEAM_OVERDUE_KIND,
  withLiveOverdue,
} from "../services/overdue-notice";
import { syncTeamOverdueNotice } from "../services/team-overdue-notice";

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
 * overdue follow-up clears it right away instead of at the next daily run. Managers (whoever
 * authorizes) get the team notice refreshed the same way (43).
 */
export async function listMyNotifications(
  ctx: TenantContext,
): Promise<{ items: NotificationItem[]; unread: number }> {
  const team = can(ctx, "prospects:authorize_exception")
    ? (await listBlockedSellers(ctx)).map((s) => ({ name: s.name, overdue: s.overdueCount }))
    : null;
  // ponytail: a write while reading the bell, the only moment we know a seller fell behind
  // (Vercel Hobby crons run once a day); move it to a frequent cron if the plan allows one.
  if (team) await syncTeamOverdueNotice(ctx, team);
  const mine = and(
    eq(notifications.tenantId, ctx.tenantId),
    eq(notifications.userId, ctx.userId),
    // Nobody late any more: the team notice goes away, like the seller's overdue one.
    team?.length === 0 ? ne(notifications.kind, TEAM_OVERDUE_KIND) : undefined,
  );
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
  const dayStart = new Date(startOfDay(inZone(new Date(), tenantTimeZone(ctx))).getTime());
  return withLiveOverdue(
    expireSameDayNotices(others, dayStart),
    notice ?? null,
    overdue,
    RECENT_LIMIT,
  );
}
