import { addMonths, format } from "date-fns";

import { AppError } from "@/lib/errors/app-error";
import { formatCalendarDate } from "@/lib/utils/format";
import { inZone } from "@/lib/utils/time-zone";

export const PURCHASE_DATE_PAST_MESSAGE = "La fecha estimada de compra no puede estar en el pasado";
/** Same horizon as follow-ups (decision 2026-12-17): further out is not a pipeline estimate. */
export const MAX_PURCHASE_MONTHS_AHEAD = 12;

/** Today, "yyyy-MM-dd" in the business time zone. */
function todayIn(timeZone: string, now: Date): string {
  return format(inZone(now, timeZone), "yyyy-MM-dd");
}

/** Latest estimated purchase date allowed today, "yyyy-MM-dd" in the business time zone. */
export function maxPurchaseDate(timeZone: string, now: Date = new Date()): string {
  return format(addMonths(inZone(now, timeZone), MAX_PURCHASE_MONTHS_AHEAD), "yyyy-MM-dd");
}

export function purchaseDateTooFarMessage(max: string): string {
  return `La fecha estimada de compra debe ser entre hoy y el ${formatCalendarDate(max)} (máximo ${MAX_PURCHASE_MONTHS_AHEAD} meses)`;
}

/**
 * The estimated purchase date goes from today to `MAX_PURCHASE_MONTHS_AHEAD` months ahead (a past
 * date would pass as Tibio data without meaning anything; 2099 is a typo). A date that went by
 * stays editable while it does not change: time made it past, not the seller. A date beyond the
 * maximum never got there with time (it only gets closer), so it is a typo saved before the rule
 * existed and is flagged even when it did not change. Pure: the form runs it too, so the error
 * shows with the others on the first submit. `null` = fine.
 */
export function purchaseDateIssue(
  date: string | null | undefined,
  previous: string | null | undefined,
  timeZone: string,
  now: Date = new Date(),
): string | null {
  if (!date) return null;
  const max = maxPurchaseDate(timeZone, now);
  if (date > max) return purchaseDateTooFarMessage(max);
  if (date === previous) return null;
  return date < todayIn(timeZone, now) ? PURCHASE_DATE_PAST_MESSAGE : null;
}

export function assertPurchaseDateInRange(
  date: string | null | undefined,
  previous: string | null | undefined,
  timeZone: string,
  now: Date = new Date(),
): void {
  const issue = purchaseDateIssue(date, previous, timeZone, now);
  if (issue) {
    throw AppError.validation(
      issue === PURCHASE_DATE_PAST_MESSAGE ? "La fecha estimada de compra ya pasó" : issue,
      { expectedPurchaseDate: [issue] },
    );
  }
}
