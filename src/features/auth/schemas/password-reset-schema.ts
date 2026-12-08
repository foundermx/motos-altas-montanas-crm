import { z } from "zod";

import { passwordSchema } from "@/features/users/schemas/user-schema";
import { PASSWORD_RESET_CODE_LENGTH } from "@/lib/auth/password-reset";
import { emailSchema } from "@/lib/validation/common";

/** Digits only; spaces from a pasted "123 456" are dropped. */
const codeSchema = z
  .string()
  .transform((v) => v.replace(/\s/g, ""))
  .pipe(
    z
      .string()
      .regex(
        new RegExp(`^\\d{${PASSWORD_RESET_CODE_LENGTH}}$`),
        `El código tiene ${PASSWORD_RESET_CODE_LENGTH} dígitos`,
      ),
  );

// ---------------------------------------------------------------------------------------------
// Server schemas (the only validation that counts)
// ---------------------------------------------------------------------------------------------

export const requestPasswordResetSchema = z.object({ email: emailSchema });

export const verifyPasswordResetCodeSchema = z.object({ email: emailSchema, code: codeSchema });

export const resetPasswordWithCodeSchema = z.object({
  email: emailSchema,
  code: codeSchema,
  password: passwordSchema,
});

// ---------------------------------------------------------------------------------------------
// Client form schemas (one per step of the login dialog)
// ---------------------------------------------------------------------------------------------

export const passwordResetEmailFormSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Ingresa tu correo")
    .pipe(z.email({ error: "Correo inválido" })),
});
export type PasswordResetEmailFormValues = z.input<typeof passwordResetEmailFormSchema>;

export const passwordResetCodeFormSchema = z.object({ code: codeSchema });
export type PasswordResetCodeFormValues = z.input<typeof passwordResetCodeFormSchema>;

export const newPasswordFormSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, {
    path: ["confirm"],
    message: "Las contraseñas no coinciden",
  });
export type NewPasswordFormValues = z.input<typeof newPasswordFormSchema>;
