import { z } from "zod";

import { passwordSchema } from "@/features/users/schemas/user-schema";
import { optionalPhoneSchema, requiredTrimmed } from "@/lib/validation/common";

// ---------------------------------------------------------------------------------------------
// Server schemas (the only validation that counts)
// ---------------------------------------------------------------------------------------------

export const updateProfileSchema = z.object({
  name: requiredTrimmed(120, "Nombre"),
  /** Own membership's number for the daily WhatsApp digest; `""` clears it. */
  whatsappPhone: optionalPhoneSchema,
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Ingresa tu contraseña actual"),
    newPassword: passwordSchema,
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    path: ["newPassword"],
    message: "La nueva contraseña debe ser distinta a la actual",
  });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

// ---------------------------------------------------------------------------------------------
// Client form schemas (strings only; the server schema normalizes)
// ---------------------------------------------------------------------------------------------

export const updateProfileFormSchema = z.object({
  name: z.string().trim().min(1, "Nombre es requerido").max(120, "Máximo 120 caracteres"),
  whatsappPhone: z
    .string()
    .trim()
    .max(30, "Máximo 30 caracteres")
    .regex(/^[0-9+()\-\s.]*$/, "Teléfono inválido")
    .optional()
    .default(""),
});
export type UpdateProfileFormValues = z.input<typeof updateProfileFormSchema>;

export const changePasswordFormSchema = z
  .object({
    currentPassword: z.string().min(1, "Ingresa tu contraseña actual"),
    newPassword: passwordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    path: ["newPassword"],
    message: "La nueva contraseña debe ser distinta a la actual",
  })
  .refine((v) => v.newPassword === v.confirm, {
    path: ["confirm"],
    message: "Las contraseñas no coinciden",
  });
export type ChangePasswordFormValues = z.input<typeof changePasswordFormSchema>;
