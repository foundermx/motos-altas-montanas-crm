import { z } from "zod";

import { uuidSchema } from "@/lib/validation/common";

/** Both sides explain themselves: the seller why they need the alta, the authorizer a rejection (48). */
export const MIN_EXCEPTION_REASON_LENGTH = 10;

const reasonSchema = (what: string) =>
  z
    .string({ error: `Escribe ${what}` })
    .trim()
    .min(
      MIN_EXCEPTION_REASON_LENGTH,
      `Escribe ${what} (al menos ${MIN_EXCEPTION_REASON_LENGTH} caracteres)`,
    )
    .max(500, "Máximo 500 caracteres");

export const requestProspectExceptionSchema = z.object({
  reason: reasonSchema("para qué necesitas el alta"),
});
export type RequestProspectExceptionInput = z.infer<typeof requestProspectExceptionSchema>;

export const decideProspectExceptionSchema = z.discriminatedUnion("decision", [
  z.object({ id: uuidSchema, decision: z.literal("approve") }),
  z.object({
    id: uuidSchema,
    decision: z.literal("reject"),
    reason: reasonSchema("por qué la rechazas"),
  }),
]);
export const undoProspectExceptionSchema = z.object({ id: uuidSchema });

/** The toast offers "Deshacer" for 5 s; the server allows some slack for a slow connection. */
export const UNDO_APPROVAL_WINDOW_MS = 30_000;

export type DecideProspectExceptionInput = z.infer<typeof decideProspectExceptionSchema>;
