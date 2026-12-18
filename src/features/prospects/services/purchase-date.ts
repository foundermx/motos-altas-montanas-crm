import { addMonths, format } from "date-fns";

import { AppError } from "@/lib/errors/app-error";
import { inZone } from "@/lib/utils/time-zone";

export const PURCHASE_DATE_PAST_MESSAGE = "La fecha estimada de compra no puede estar en el pasado";
/** Same horizon as follow-ups (decision 2026-12-17): further out is not a pipeline estimate. */
export const MAX_PURCHASE_MONTHS_AHEAD = 12;

/** Latest estimated purchase date allowed today, "yyyy-MM-dd" in the business time zone. */
export function maxPurchaseDate(timeZone: string, now: Date = new Date()): string {
  return format(addMonths(inZone(now, timeZone), MAX_PURCHASE_MONTHS_AHEAD), "yyyy-MM-dd");
}

export function purchaseDateTooFarMessage(max: string): string {
  const [y, m, d] = max.split("-");
  return `La fecha estimada de compra puede ser como máximo el ${d}/${m}/${y} (${MAX_PURCHASE_MONTHS_AHEAD} meses)`;
}

/**
 * The estimated purchase date goes from today to `MAX_PURCHASE_MONTHS_AHEAD` months ahead (a past
 * date would pass as Tibio data without meaning anything; 2099 is a typo). Only checked when it
 * changes, so a lead whose date already went by stays editable. Pure: the form runs it too, so the
 * error shows with the others on the first submit. `null` = fine.
 */
export function purchaseDateIssue(
  date: string | null | undefined,
  previous: string | null | undefined,
  timeZone: string,
  now: Date = new Date(),
): string | null {
  if (!date || date === previous) return null;
  if (date < format(inZone(now, timeZone), "yyyy-MM-dd")) return PURCHASE_DATE_PAST_MESSAGE;
  const max = maxPurchaseDate(timeZone, now);
  return date > max ? purchaseDateTooFarMessage(max) : null;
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
