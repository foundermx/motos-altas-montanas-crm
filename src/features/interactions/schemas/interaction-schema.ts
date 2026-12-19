import { format, startOfDay } from "date-fns";
import { es } from "date-fns/locale";
import { z } from "zod";

import { inZone } from "@/lib/utils/time-zone";
import { dateSchema, optionalTrimmed, requiredTrimmed, uuidSchema } from "@/lib/validation/common";

/** An interaction may be logged "right now" with some clock drift, never in the future. */
export const MAX_FUTURE_MS = 5 * 60 * 1000;

export function isNotFarFuture(date: Date, now: Date = new Date()): boolean {
  return date.getTime() <= now.getTime() + MAX_FUTURE_MS;
}

const FUTURE_MESSAGE = "La fecha no puede estar en el futuro";

/**
 * An interaction happened on or after the day the prospect was registered (business time zone):
 * a call "two years ago" on a lead created today is a typo (decision 2026-12-17: no earlier).
 */
export function earliestInteractionAt(prospectCreatedAt: Date, timeZone: string): Date {
  return new Date(startOfDay(inZone(prospectCreatedAt, timeZone)).getTime());
}

/** "La fecha debe estar entre el 17 dic 2026 y ahora" (day in the business time zone). */
export function interactionRangeMessage(earliest: Date, timeZone: string): string {
  return `La fecha debe estar entre el ${format(inZone(earliest, timeZone), "d MMM yyyy", { locale: es })} (alta del prospecto) y ahora`;
}

/** Optional uuid coming from a form ("" → null). */
const optionalUuid = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .pipe(uuidSchema.nullable())
  .nullable()
  .optional();

/** How a contact went and what follows: same fields when logging it or completing a follow-up. */
export const contactFields = {
  outcomeId: optionalUuid,
  /** "Mover a <etapa>": the stage the outcome leads to, when the user keeps the box checked. */
  stageId: optionalUuid,
  /** Required when that stage cancels the lead (same rule as cancelling, `cancel-rules.ts`). */
  lostReason: optionalTrimmed(1000),
  /** "Próximo paso": the follow-up created in the same save. */
  nextFollowUp: z
    .object({ title: requiredTrimmed(160, "Qué hay que hacer"), dueAt: dateSchema })
    .nullable()
    .optional(),
};
export type ContactInput = {
  [K in keyof typeof contactFields]?: z.infer<(typeof contactFields)[K]>;
};

export const createInteractionSchema = z.object({
  prospectId: uuidSchema,
  typeId: uuidSchema,
  occurredAt: dateSchema.refine((d) => isNotFarFuture(d), FUTURE_MESSAGE),
  notes: optionalTrimmed(2000),
  ...contactFields,
});
export type CreateInteractionInput = z.infer<typeof createInteractionSchema>;

export const deleteInteractionSchema = z.object({ id: uuidSchema });
export type DeleteInteractionInput = z.infer<typeof deleteInteractionSchema>;
