/**
 * The overdue-follow-ups notice is ONE per user: the daily job refreshes it (stable dedupe key)
 * instead of adding another, and the bell shows the live count in between, hiding the notice as
 * soon as nothing is overdue. Pure, so the job, the bell and the tests share it.
 */
export const OVERDUE_NOTICE_KIND = "follow_ups_overdue";
/** Agenda filtered to overdue follow-ups (`status=overdue`, see `agendaFiltersSchema`). */
export const OVERDUE_FOLLOW_UPS_HREF = "/follow-ups?status=overdue";

export function overdueNoticeTitle(overdue: number): string {
  return overdue === 1 ? "Tienes 1 seguimiento vencido" : `Tienes ${overdue} seguimientos vencidos`;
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
