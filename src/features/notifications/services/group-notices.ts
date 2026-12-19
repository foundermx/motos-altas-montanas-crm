/** Kinds that repeat by nature (one per lead, one per day): only the newest one shows up front. */
const REPEATING_KINDS = new Set(["stale_lead", "follow_up_reminder", "follow_ups_due_today"]);

export type Grouped<T> = T & { similar: T[] };

/**
 * Folds repeated notices of the same kind under the newest one. Input comes newest first and the
 * order is kept, so the menu shows each subject once and the badge still counts every notice.
 */
export function groupNotices<T extends { kind: string }>(items: readonly T[]): Grouped<T>[] {
  const out: Grouped<T>[] = [];
  const first = new Map<string, Grouped<T>>();
  for (const item of items) {
    const head = REPEATING_KINDS.has(item.kind) ? first.get(item.kind) : undefined;
    if (head) {
      head.similar.push(item);
      continue;
    }
    const entry = { ...item, similar: [] };
    out.push(entry);
    first.set(item.kind, entry);
  }
  return out;
}
