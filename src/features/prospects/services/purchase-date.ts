import { format } from "date-fns";

import { AppError } from "@/lib/errors/app-error";
import { inZone } from "@/lib/utils/time-zone";

/**
 * The estimated purchase date cannot be in the past (it would pass as Tibio data without meaning
 * anything). Only checked when it changes, so a lead whose date already went by stays editable.
 */
export function assertPurchaseDateNotPast(
  date: string | null | undefined,
  previous: string | null | undefined,
  timeZone: string,
  now: Date = new Date(),
): void {
  if (!date || date === previous) return;
  if (date < format(inZone(now, timeZone), "yyyy-MM-dd")) {
    throw AppError.validation("La fecha estimada de compra ya pasó", {
      expectedPurchaseDate: ["La fecha estimada de compra no puede estar en el pasado"],
    });
  }
}
