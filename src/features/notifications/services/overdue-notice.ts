/**
 * The overdue-follow-ups notice is ONE per user: the daily job refreshes it (stable dedupe key)
 * instead of adding another, and the bell shows the live count in between, hiding the notice as
 * soon as nothing is overdue. Pure, so the job, the bell and the tests share it.
 */
export const OVERDUE_NOTICE_KIND = "follow_ups_overdue";
export const OVERDUE_NOTICE_KEY = "overdue";
/** Agenda filtered to overdue follow-ups (`status=overdue`, see `agendaFiltersSchema`). */
export const OVERDUE_FOLLOW_UPS_HREF = "/follow-ups?status=overdue";

export function overdueNoticeTitle(overdue: number): string {
  return overdue === 1 ? "Tienes 1 seguimiento vencido" : `Tienes ${overdue} seguimientos vencidos`;
}

/** `blocked`: the member can't register prospects while late (no `bypass_overdue_block`). */
export function overdueNoticeBody(blocked: boolean): string {
  return blocked
    ? "No podrás registrar prospectos nuevos hasta completarlos."
    : "Complétalos o reprográmalos.";
}

/** The stored notice said fewer overdue follow-ups than `overdue`: one more fell due since (50). */
export function moreOverdueThan(storedTitle: string, overdue: number): boolean {
  // ponytail: reads the count back from the title it wrote (`overdueNoticeTitle`).
  return Number(storedTitle.match(/\d+/)?.[0] ?? 0) < overdue;
}

/**
 * Bell items: the newest other notices plus the ONE overdue notice, retitled with the live count
 * and dropped when nothing is overdue. The query fetches the overdue notice apart, so stale copies
 * (days before the one-notice fix stored one per day) never push real notices off the list.
 * `unread` counts what the menu shows: the badge and the list always agree.
 */
export function withLiveOverdue<
  T extends { kind: string; title: string; readAt: Date | null; createdAt: Date },
>(others: T[], notice: T | null, overdue: number, limit: number): { items: T[]; unread: number } {
  const all =
    notice && overdue > 0 ? [...others, { ...notice, title: overdueNoticeTitle(overdue) }] : others;
  const items = all.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, limit);
  return { items, unread: items.filter((n) => !n.readAt).length };
}

/**
 * The managers' "integrantes con seguimientos vencidos" notice is ONE per manager too, and live
 * (43): the bell rewrites it with the current team every time it loads, so it is not stale until the
 * next 8:00 run. It is unread again only when someone new falls behind, not when a count changes.
 */
export const TEAM_OVERDUE_KIND = "team_overdue_digest";
export const TEAM_OVERDUE_KEY = "team-overdue";

export type LateMember = { name: string; overdue: number };

export function teamOverdueText(team: LateMember[]): { title: string; body: string } {
  return {
    title:
      team.length === 1
        ? "1 integrante con seguimientos vencidos"
        : `${team.length} integrantes con seguimientos vencidos`,
    body: [...team]
      .sort((a, b) => b.overdue - a.overdue)
      .map((m) => `${m.name} (${m.overdue})`)
      .join(", "),
  };
}

/** Someone in `team` was not named in the notice the manager already had. */
export function someoneNewIsLate(previousBody: string | null, team: LateMember[]): boolean {
  // ponytail: matches names in the stored text; store member ids if two members share a name.
  return team.some((m) => !previousBody?.includes(`${m.name} (`));
}

/** Notices that only mean something on the day they were sent ("Autorizado: … hoy", "Hoy tienes 3…"). */
const SAME_DAY_KINDS = new Set(["exception_approved", "follow_ups_due_today"]);

/**
 * A same-day notice from an earlier day counts as read: an authorization for "hoy" from 3 nov
 * should not keep the bell lit (47). `dayStart`: start of today in the business time zone.
 */
export function expireSameDayNotices<
  T extends { kind: string; readAt: Date | null; createdAt: Date },
>(items: T[], dayStart: Date): T[] {
  return items.map((n) =>
    SAME_DAY_KINDS.has(n.kind) && !n.readAt && n.createdAt < dayStart
      ? { ...n, readAt: n.createdAt }
      : n,
  );
}
