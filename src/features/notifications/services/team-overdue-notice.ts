import "server-only";

import { and, eq } from "drizzle-orm";

import { db } from "@/db/client";
import { notifications } from "@/db/schema/notifications";
import type { TenantContext } from "@/lib/tenant/types";

import {
  OVERDUE_FOLLOW_UPS_HREF,
  someoneNewIsLate,
  TEAM_OVERDUE_KEY,
  TEAM_OVERDUE_KIND,
  teamOverdueText,
  type LateMember,
} from "./overdue-notice";

/**
 * Brings the viewer's team-overdue notice up to date (43): created when someone on the team is late,
 * rewritten with the live counts, unread again when someone new falls behind. One row per manager
 * (`dedupeKey`), so it never repeats. An empty team leaves the row alone (the bell hides it).
 */
export async function syncTeamOverdueNotice(
  ctx: Pick<TenantContext, "tenantId" | "userId">,
  team: LateMember[],
  now: Date = new Date(),
): Promise<void> {
  if (team.length === 0) return;
  const { title, body } = teamOverdueText(team);
  const mine = and(
    eq(notifications.tenantId, ctx.tenantId),
    eq(notifications.userId, ctx.userId),
    eq(notifications.dedupeKey, TEAM_OVERDUE_KEY),
  );
  const [stored] = await db
    .select({ id: notifications.id, body: notifications.body })
    .from(notifications)
    .where(mine)
    .limit(1);
  if (stored?.body === body) return;
  if (!stored) {
    await db
      .insert(notifications)
      .values({
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        kind: TEAM_OVERDUE_KIND,
        title,
        body,
        href: OVERDUE_FOLLOW_UPS_HREF,
        dedupeKey: TEAM_OVERDUE_KEY,
        createdAt: now,
      })
      .onConflictDoNothing();
    return;
  }
  await db
    .update(notifications)
    .set({
      title,
      body,
      ...(someoneNewIsLate(stored.body, team) ? { readAt: null, createdAt: now } : {}),
    })
    .where(eq(notifications.id, stored.id));
}
