import { endOfDay, endOfMonth, endOfWeek, startOfDay, startOfMonth, startOfWeek } from "date-fns";

import type { PeriodPreset } from "@/lib/validation/common";

export type DateRange = { from: Date; to: Date };

/**
 * Resolves a dashboard period preset into a concrete range.
 * Weeks start on Monday (commercial convention in MX).
 */
export function resolvePeriod(
  preset: PeriodPreset,
  custom?: { from?: Date | null; to?: Date | null },
  now: Date = new Date(),
): DateRange {
  switch (preset) {
    case "today":
      return { from: startOfDay(now), to: endOfDay(now) };
    case "week":
      return {
        from: startOfWeek(now, { weekStartsOn: 1 }),
        to: endOfWeek(now, { weekStartsOn: 1 }),
      };
    case "month":
      return { from: startOfMonth(now), to: endOfMonth(now) };
    case "custom": {
      const from = custom?.from ? startOfDay(custom.from) : startOfMonth(now);
      const to = custom?.to ? endOfDay(custom.to) : endOfDay(now);
      return from <= to ? { from, to } : { from: to, to: from };
    }
  }
}
