import "server-only";

import { and, eq } from "drizzle-orm";

import { db } from "@/db/client";
import { notifications } from "@/db/schema/notifications";
import { can } from "@/lib/permissions/can";
import type { TenantContext } from "@/lib/tenant/types";

import {
  moreOverdueThan,
  OVERDUE_FOLLOW_UPS_HREF,
  OVERDUE_NOTICE_KEY,
  OVERDUE_NOTICE_KIND,
  overdueNoticeBody,
  overdueNoticeTitle,
  someoneNewIsLate,
  TEAM_OVERDUE_KEY,
  TEAM_OVERDUE_KIND,
  teamOverdueText,
  type LateMember,
} from "./overdue-notice";

type Viewer = Pick<TenantContext, "tenantId" | "userId">;
type OngoingNotice = { kind: string; key: string; title: string; body: string; href: string };

/**
 * Brings one of the viewer's ongoing notices up to date while the bell loads (43, 50): created when
 * missing, rewritten with the live text when it changed (its time becomes now, so "Tienes 7 vencidos"
 * never shows the 08:00 time of a 3), unread again only when `isNews`. One row per user (`key`).
 * ponytail: a bump before the 8:00 run makes that run skip the user's notice and its WhatsApp digest
 * (`refreshBefore` = start of day); key the digest on its own row if WhatsApp goes live and it matters.
 */
async function syncOngoingNotice(
  ctx: Viewer,
  notice: OngoingNotice,
  isNews: (stored: { title: string; body: string | null }) => boolean,
  now: Date,
): Promise<void> {
  const [stored] = await db
    .select({ id: notifications.id, title: notifications.title, body: notifications.body })
    .from(notifications)
    .where(
      and(
        eq(notifications.tenantId, ctx.tenantId),
        eq(notifications.userId, ctx.userId),
        eq(notifications.dedupeKey, notice.key),
      ),
    )
    .limit(1);
  if (stored?.title === notice.title && stored.body === notice.body) return;
  const { key, ...text } = notice;
  if (!stored) {
    await db
      .insert(notifications)
      .values({
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        ...text,
        dedupeKey: key,
        createdAt: now,
      })
      .onConflictDoNothing();
    return;
  }
  await db
    .update(notifications)
    .set({ ...text, createdAt: now, ...(isNews(stored) ? { readAt: null } : {}) })
    .where(eq(notifications.id, stored.id));
}

/** Managers: who on the team is late, unread again when someone new falls behind (43). */
export async function syncTeamOverdueNotice(
  ctx: Viewer,
  team: LateMember[],
  now: Date = new Date(),
): Promise<void> {
  // An empty team leaves the row alone (the bell hides it).
  if (team.length === 0) return;
  await syncOngoingNotice(
    ctx,
    {
      kind: TEAM_OVERDUE_KIND,
      key: TEAM_OVERDUE_KEY,
      ...teamOverdueText(team),
      href: OVERDUE_FOLLOW_UPS_HREF,
    },
    (stored) => someoneNewIsLate(stored.body, team),
    now,
  );
}

/**
 * The member's own "Tienes N seguimientos vencidos", counted like the creation block and the
 * managers' notice: what is past due right now, not what is due later today (50). Unread again when
 * the count grows. Nothing overdue leaves the row alone (the bell hides it).
 */
export async function syncOverdueNotice(
  ctx: Viewer & Pick<TenantContext, "role">,
  overdue: number,
  now: Date = new Date(),
): Promise<void> {
  if (overdue === 0) return;
  await syncOngoingNotice(
    ctx,
    {
      kind: OVERDUE_NOTICE_KIND,
      key: OVERDUE_NOTICE_KEY,
      title: overdueNoticeTitle(overdue),
      body: overdueNoticeBody(!can(ctx, "prospects:bypass_overdue_block")),
      href: OVERDUE_FOLLOW_UPS_HREF,
    },
    (stored) => moreOverdueThan(stored.title, overdue),
    now,
  );
}
