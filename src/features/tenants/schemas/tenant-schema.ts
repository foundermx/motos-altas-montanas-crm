import { z } from "zod";

import { requiredTrimmed } from "@/lib/validation/common";

export const tenantSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Mínimo 3 caracteres")
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Usa minúsculas, números y guiones");

export const updateTenantSettingsSchema = z.object({
  name: requiredTrimmed(160, "Nombre"),
  timezone: requiredTrimmed(64, "Zona horaria"),
  currency: z.string().trim().length(3, "Usa un código ISO de 3 letras").toUpperCase(),
});
export type UpdateTenantSettingsInput = z.infer<typeof updateTenantSettingsSchema>;

export const switchTenantSchema = z.object({ tenantId: z.uuid() });
