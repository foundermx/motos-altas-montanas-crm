import { format } from "date-fns";

import { AppError } from "@/lib/errors/app-error";
import { inZone } from "@/lib/utils/time-zone";

export const PURCHASE_DATE_PAST_MESSAGE = "La fecha estimada de compra no puede estar en el pasado";

/**
 * The estimated purchase date cannot be in the past (it would pass as Tibio data without meaning
 * anything). Only checked when it changes, so a lead whose date already went by stays editable.
 * Pure: the form runs it too, so the error shows with the others on the first submit.
 */
export function isPurchaseDatePast(
  date: string | null | undefined,
  previous: string | null | undefined,
  timeZone: string,
  now: Date = new Date(),
): boolean {
  if (!date || date === previous) return false;
  return date < format(inZone(now, timeZone), "yyyy-MM-dd");
}

export function assertPurchaseDateNotPast(
  date: string | null | undefined,
  previous: string | null | undefined,
  timeZone: string,
  now: Date = new Date(),
): void {
  if (isPurchaseDatePast(date, previous, timeZone, now)) {
    throw AppError.validation("La fecha estimada de compra ya pasó", {
      expectedPurchaseDate: [PURCHASE_DATE_PAST_MESSAGE],
    });
  }
}
