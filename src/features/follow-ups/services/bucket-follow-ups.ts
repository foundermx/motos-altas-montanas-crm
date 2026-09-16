import { addDays, endOfDay, isSameDay, startOfDay, startOfWeek } from "date-fns";

import { inZone } from "@/lib/utils/time-zone";

/** Agenda buckets for pending follow-ups, relative to a reference instant. */
export type AgendaBucket = "overdue" | "today" | "upcoming" | "later";

export const AGENDA_BUCKET_LABELS: Record<AgendaBucket, string> = {
  overdue: "Vencidos",
  today: "Hoy",
  upcoming: "Próximos 7 días",
  later: "Después",
};

export const AGENDA_BUCKETS: AgendaBucket[] = ["overdue", "today", "upcoming", "later"];

export type Bucketed<T> = Record<AgendaBucket, T[]>;

/** Days after today (inclusive of the last day) that count as "próximos". */
export const UPCOMING_DAYS = 7;

/**
 * Classifies one due date:
 *  - overdue  → before the start of today
 *  - today    → any time today (including earlier today)
 *  - upcoming → tomorrow … today + 7 days (end of day)
 *  - later    → anything after that
 */
export function bucketFor(dueAt: Date, now: Date = new Date(), tz?: string): AgendaBucket {
  const base = tz ? inZone(now, tz) : now;
  const t = dueAt.getTime();
  if (t < startOfDay(base).getTime()) return "overdue";
  if (t <= endOfDay(base).getTime()) return "today";
  if (t <= endOfDay(addDays(base, UPCOMING_DAYS)).getTime()) return "upcoming";
  return "later";
}

/** Pure grouping used by the list view and the summary chips. Preserves input order. */
export function bucketFollowUps<T extends { dueAt: Date }>(
  items: readonly T[],
  now: Date = new Date(),
  tz?: string,
): Bucketed<T> {
  const out: Bucketed<T> = { overdue: [], today: [], upcoming: [], later: [] };
  for (const item of items) out[bucketFor(item.dueAt, now, tz)].push(item);
  return out;
}

export function bucketCounts<T>(b: Bucketed<T>): Record<AgendaBucket, number> {
  return {
    overdue: b.overdue.length,
    today: b.today.length,
    upcoming: b.upcoming.length,
    later: b.later.length,
  };
}

/** Monday of the week containing `date` (commercial convention in MX). */
export function weekStartOf(date: Date, tz?: string): Date {
  return startOfWeek(tz ? inZone(date, tz) : date, { weekStartsOn: 1 });
}

export type WeekDay<T> = { date: Date; items: T[] };

/** Splits items into the 7 days of the week that starts on `weekStart` (Monday). */
export function groupByWeekDay<T extends { dueAt: Date }>(
  items: readonly T[],
  weekStart: Date,
  tz?: string,
): WeekDay<T>[] {
  const start = tz ? inZone(weekStart, tz) : weekStart;
  const days: WeekDay<T>[] = Array.from({ length: 7 }, (_, i) => ({
    date: startOfDay(addDays(start, i)),
    items: [],
  }));
  for (const item of items) {
    const due = tz ? inZone(item.dueAt, tz) : item.dueAt;
    const day = days.find((d) => isSameDay(d.date, due));
    if (day) day.items.push(item);
  }
  return days;
}

/** Whether a pending follow-up is past due (used for overdue styling). */
export function isOverdue(dueAt: Date, now: Date = new Date()): boolean {
  return dueAt.getTime() < now.getTime();
}
