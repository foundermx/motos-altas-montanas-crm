import { z } from "zod";

import { parseDateTimeLocalValue } from "@/components/shared/datetime-local";
import { dateSchema, optionalTrimmed, uuidSchema } from "@/lib/validation/common";

/** An interaction may be logged "right now" with some clock drift, never in the future. */
export const MAX_FUTURE_MS = 5 * 60 * 1000;

export function isNotFarFuture(date: Date, now: Date = new Date()): boolean {
  return date.getTime() <= now.getTime() + MAX_FUTURE_MS;
}

const FUTURE_MESSAGE = "La fecha no puede estar en el futuro";

/** Optional uuid coming from a form ("" → null). */
const optionalUuid = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .pipe(uuidSchema.nullable())
  .nullable()
  .optional();

export const createInteractionSchema = z.object({
  prospectId: uuidSchema,
  typeId: uuidSchema,
  outcomeId: optionalUuid,
  occurredAt: dateSchema.refine((d) => isNotFarFuture(d), FUTURE_MESSAGE),
  notes: optionalTrimmed(2000),
  /** "Mover a <etapa>": the stage the outcome leads to, when the user keeps the box checked. */
  stageId: optionalUuid,
  /** Required when that stage cancels the lead (same rule as cancelling, `cancel-rules.ts`). */
  lostReason: optionalTrimmed(1000),
});
export type CreateInteractionInput = z.infer<typeof createInteractionSchema>;

export const deleteInteractionSchema = z.object({ id: uuidSchema });
export type DeleteInteractionInput = z.infer<typeof deleteInteractionSchema>;

/** Client-side form values (react-hook-form). Strings only; the server schema normalizes. */
export const interactionFormSchema = z.object({
  typeId: z.string().min(1, "Selecciona el tipo de interacción"),
  outcomeId: z.string().optional().default(""),
  occurredAt: z
    .string()
    .min(1, "La fecha es requerida")
    .refine((v) => parseDateTimeLocalValue(v) !== null, "Fecha inválida")
    .refine((v) => {
      const d = parseDateTimeLocalValue(v);
      return d === null || isNotFarFuture(d);
    }, FUTURE_MESSAGE),
  notes: z.string().trim().max(2000, "Máximo 2000 caracteres").optional().default(""),
});
export type InteractionFormValues = z.input<typeof interactionFormSchema>;
