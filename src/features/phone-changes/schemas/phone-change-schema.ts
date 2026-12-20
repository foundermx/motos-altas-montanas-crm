import { z } from "zod";

import { optionalTrimmed, uuidSchema } from "@/lib/validation/common";
import { isValidPhone } from "@/lib/utils/phone";

const PHONE_MESSAGE = "Captura 10 dígitos, con o sin +52";

/** New WhatsApp number: required and a valid 10-digit national number (prefixes allowed). */
const requestedPhoneSchema = z
  .string()
  .trim()
  .min(1, "Captura el número nuevo")
  .max(30, "Máximo 30 caracteres")
  .refine(isValidPhone, PHONE_MESSAGE);

// ---------------------------------------------------------------------------------------------
// Server schemas (the only validation that counts)
// ---------------------------------------------------------------------------------------------

export const requestPhoneChangeSchema = z.object({
  requestedPhone: requestedPhoneSchema,
  reason: optionalTrimmed(500),
});
export type RequestPhoneChangeInput = z.infer<typeof requestPhoneChangeSchema>;

export const decidePhoneChangeSchema = z.object({
  id: uuidSchema,
  decision: z.enum(["approve", "reject"]),
});
export type DecidePhoneChangeInput = z.infer<typeof decidePhoneChangeSchema>;

// ---------------------------------------------------------------------------------------------
// Client form schema (strings only; the server schema normalizes)
// ---------------------------------------------------------------------------------------------

export const requestPhoneChangeFormSchema = z.object({
  requestedPhone: requestedPhoneSchema,
  reason: z.string().trim().max(500, "Máximo 500 caracteres").optional().default(""),
});
export type RequestPhoneChangeFormValues = z.input<typeof requestPhoneChangeFormSchema>;
