import { endOfDay, endOfMonth, endOfWeek, startOfDay, startOfMonth, startOfWeek } from "date-fns";

import type { PeriodPreset } from "@/lib/validation/common";

import { calendarDayInZone, inZone } from "./time-zone";

export type DateRange = { from: Date; to: Date };

const toPlain = (d: Date): Date => new Date(d.getTime());

/**
 * Resolves a dashboard/list period preset into a concrete instant range.
 * Weeks start on Monday (commercial convention in MX). When `tz` is given, day/week/month
 * boundaries are computed in that (tenant) time zone; otherwise in the process zone.
 */
export function resolvePeriod(
  preset: PeriodPreset,
  custom?: { from?: Date | null; to?: Date | null },
  now: Date = new Date(),
  tz?: string,
): DateRange {
  const base = tz ? inZone(now, tz) : now;
  const day = (d: Date) => (tz ? calendarDayInZone(d, tz) : d);

  switch (preset) {
    case "today":
      return { from: toPlain(startOfDay(base)), to: toPlain(endOfDay(base)) };
    case "week":
      return {
        from: toPlain(startOfWeek(base, { weekStartsOn: 1 })),
        to: toPlain(endOfWeek(base, { weekStartsOn: 1 })),
      };
    case "month":
      return { from: toPlain(startOfMonth(base)), to: toPlain(endOfMonth(base)) };
    case "custom": {
      const from = custom?.from
        ? toPlain(startOfDay(day(custom.from)))
        : toPlain(startOfMonth(base));
      const to = custom?.to ? toPlain(endOfDay(day(custom.to))) : toPlain(endOfDay(base));
      return from <= to ? { from, to } : { from: to, to: from };
    }
  }
}
