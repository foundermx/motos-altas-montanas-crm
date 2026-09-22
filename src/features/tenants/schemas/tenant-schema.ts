import { z } from "zod";

import {
  ACTIVITY_RETENTION_MONTHS_OPTIONS,
  isActivityRetentionMonths,
  type ActivityRetentionMonths,
} from "@/lib/audit/retention";
import { requiredTrimmed } from "@/lib/validation/common";

export const tenantSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Mínimo 3 caracteres")
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Usa minúsculas, números y guiones");

/** Retention window: the form sends the select value as a string; the server normalizes. */
export const activityRetentionMonthsSchema = z
  .union([z.string(), z.number()])
  .transform((v, ctx): ActivityRetentionMonths => {
    const n = typeof v === "number" ? v : Number(v.trim());
    if (!isActivityRetentionMonths(n)) {
      ctx.addIssue({ code: "custom", message: "Periodo de retención inválido" });
      return z.NEVER;
    }
    return n;
  });

/** True when the runtime's Intl knows the zone (IANA names and aliases such as "UTC"). */
export function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

// Both settings feed `Intl`/`TZDate` in every page of the tenant: an invalid value would throw at
// render time and take the whole tenant down, so the server validates them, not just the form.
export const updateTenantSettingsSchema = z.object({
  name: requiredTrimmed(160, "Nombre"),
  timezone: requiredTrimmed(64, "Zona horaria").refine(isValidTimeZone, "Zona horaria inválida"),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Usa un código ISO de 3 letras"),
  activityRetentionMonths: activityRetentionMonthsSchema,
});
export type UpdateTenantSettingsInput = z.infer<typeof updateTenantSettingsSchema>;

/** Client-side form values (react-hook-form): strings only; the server schema normalizes. */
export const tenantSettingsFormSchema = z.object({
  name: requiredTrimmed(160, "Nombre"),
  timezone: requiredTrimmed(64, "Zona horaria"),
  currency: z.string().trim().length(3, "Usa un código ISO de 3 letras"),
  activityRetentionMonths: z.enum(
    ACTIVITY_RETENTION_MONTHS_OPTIONS.map(String) as [string, ...string[]],
    "Periodo de retención inválido",
  ),
});
export type TenantSettingsFormValues = z.input<typeof tenantSettingsFormSchema>;

export const switchTenantSchema = z.object({ tenantId: z.uuid() });
