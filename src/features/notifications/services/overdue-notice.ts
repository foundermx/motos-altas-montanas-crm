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
 * Bell items with the overdue notice reconciled with the live count: retitled with it, only the
 * newest copy kept (days before this fix stored one per day), dropped when nothing is overdue.
 * `unread` counts the overdue notice at most once.
 */
export function withLiveOverdue<T extends { kind: string; title: string }>(
  items: T[],
  unread: { others: number; overdue: number },
  overdue: number,
): { items: T[]; unread: number } {
  let shown = false;
  const out: T[] = [];
  for (const n of items) {
    if (n.kind !== OVERDUE_NOTICE_KIND) out.push(n);
    else if (overdue > 0 && !shown) {
      shown = true;
      out.push({ ...n, title: overdueNoticeTitle(overdue) });
    }
  }
  return { items: out, unread: unread.others + (overdue > 0 && unread.overdue > 0 ? 1 : 0) };
}
