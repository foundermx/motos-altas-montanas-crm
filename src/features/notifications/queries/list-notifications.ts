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
import { syncOverdueNotice, syncTeamOverdueNotice } from "../services/team-overdue-notice";

export type NotificationItem = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  href: string | null;
  dedupeKey: string | null;
  readAt: Date | null;
  createdAt: Date;
};

const RECENT_LIMIT = 20;

/**
 * The current user's latest notifications in the active tenant + unread count, both from the same
 * rows (`withLiveOverdue`). The overdue notice is rewritten with the live count (and the time it
 * changed) and completing the last overdue follow-up clears it right away, instead of at the next
 * daily run (50). Managers (whoever authorizes) get the team notice refreshed the same way (43).
 */
export async function listMyNotifications(
  ctx: TenantContext,
): Promise<{ items: NotificationItem[]; unread: number }> {
  const [team, overdue] = await Promise.all([
    can(ctx, "prospects:authorize_exception")
      ? listBlockedSellers(ctx).then((rows) =>
          rows.map((s) => ({ name: s.name, overdue: s.overdueCount })),
        )
      : null,
    countOverdueFollowUps(ctx, ctx.userId),
  ]);
  // ponytail: writes while reading the bell, the only moment we know someone fell behind
  // (Vercel Hobby crons run once a day); move them to a frequent cron if the plan allows one.
  await Promise.all([
    team ? syncTeamOverdueNotice(ctx, team) : null,
    syncOverdueNotice(ctx, overdue),
  ]);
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
    dedupeKey: notifications.dedupeKey,
    readAt: notifications.readAt,
    createdAt: notifications.createdAt,
  };
  const [others, [notice]] = await Promise.all([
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
  ]);
  const dayStart = new Date(startOfDay(inZone(new Date(), tenantTimeZone(ctx))).getTime());
  return withLiveOverdue(
    expireSameDayNotices(others, dayStart),
    notice ?? null,
    overdue,
    RECENT_LIMIT,
  );
}
