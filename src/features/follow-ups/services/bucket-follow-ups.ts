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
 * The ONE definition of the agenda buckets, shared by the lists, board, week, counters, dashboard,
 * the seller block and the daily digest (SQL callers use these instants):
 *  - overdue  → before now (whatever the day: today 12:00 is overdue at 12:01)
 *  - today    → now … end of today
 *  - upcoming → tomorrow … today + 7 days (end of day)
 *  - later    → anything after that
 * Days are calendar days in `tz` (the tenant's zone).
 */
export function agendaBounds(now: Date = new Date(), tz?: string) {
  const base = tz ? inZone(now, tz) : now;
  return {
    overdueBefore: new Date(now.getTime()),
    todayEnd: new Date(endOfDay(base).getTime()),
    upcomingEnd: new Date(endOfDay(addDays(base, UPCOMING_DAYS)).getTime()),
  };
}

export function bucketFor(dueAt: Date, now: Date = new Date(), tz?: string): AgendaBucket {
  const b = agendaBounds(now, tz);
  const t = dueAt.getTime();
  if (t < b.overdueBefore.getTime()) return "overdue";
  if (t <= b.todayEnd.getTime()) return "today";
  if (t <= b.upcomingEnd.getTime()) return "upcoming";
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

/** Whether a pending follow-up is past due (same rule as the "Vencidos" bucket). */
export function isOverdue(dueAt: Date, now: Date = new Date()): boolean {
  return bucketFor(dueAt, now) === "overdue";
}
