import { z } from "zod";

import { isBranchScopedRole, ROLES } from "@/lib/permissions/roles";
import {
  emailSchema,
  optionalPhoneSchema,
  optionalTrimmed,
  paginationSchema,
  requiredTrimmed,
  userIdSchema,
  uuidSchema,
} from "@/lib/validation/common";

export const roleSchema = z.enum(ROLES, { error: "Rol inválido" });

export const passwordSchema = z
  .string()
  .min(8, "La contraseña debe tener al menos 8 caracteres")
  .max(128, "Máximo 128 caracteres");

/** `""` → null so optional selects can submit an empty value. */
const optionalBranchIdSchema = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .pipe(uuidSchema.nullable())
  .nullable()
  .optional();

// ---------------------------------------------------------------------------------------------
// Server schemas (the only validation that counts)
// ---------------------------------------------------------------------------------------------

export const createUserSchema = z.object({
  name: requiredTrimmed(120, "Nombre"),
  email: emailSchema,
  role: roleSchema,
  branchId: optionalBranchIdSchema,
  /** For the daily WhatsApp digest (optional). */
  whatsappPhone: optionalPhoneSchema,
});
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateMembershipSchema = z.object({
  id: uuidSchema,
  name: requiredTrimmed(120, "Nombre"),
  role: roleSchema,
  branchId: optionalBranchIdSchema,
  whatsappPhone: optionalPhoneSchema,
});
export type UpdateMembershipInput = z.infer<typeof updateMembershipSchema>;

/** One seller takes everything; several share it evenly (`splitPortfolio`). */
const transferToSchema = z.array(userIdSchema).max(50);

export const setMembershipActiveSchema = z.object({
  id: uuidSchema,
  isActive: z.boolean(),
  /** When deactivating: sellers who share the open leads and pending follow-ups. */
  transferTo: transferToSchema.optional(),
});
export type SetMembershipActiveInput = z.infer<typeof setMembershipActiveSchema>;

export const memberIdSchema = z.object({ id: uuidSchema });
export const transferPortfolioSchema = z.object({
  id: uuidSchema,
  transferTo: transferToSchema.min(1, "Elige a quién pasarle la cartera"),
});

export const resetPasswordSchema = z.object({ id: uuidSchema, password: passwordSchema });
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const userStatusFilterSchema = z.enum(["active", "inactive", "all"]);
export type UserStatusFilter = z.infer<typeof userStatusFilterSchema>;

/** URL filters for /users. Invalid values fall back to defaults instead of failing the page. */
export const userFiltersSchema = paginationSchema.extend({
  q: optionalTrimmed(120).catch(null),
  role: roleSchema.optional().catch(undefined),
  branchId: uuidSchema.optional().catch(undefined),
  status: userStatusFilterSchema.default("active").catch("active"),
});
export type UserFilters = z.infer<typeof userFiltersSchema>;

// ---------------------------------------------------------------------------------------------
// Client form schemas (strings only; the server schema normalizes)
// ---------------------------------------------------------------------------------------------

const nameField = z.string().trim().min(1, "Nombre es requerido").max(120, "Máximo 120 caracteres");
const roleField = z.enum(ROLES, { error: "Selecciona un rol" });
const branchField = z.string().optional().default("");
const whatsappField = z
  .string()
  .trim()
  .max(30, "Máximo 30 caracteres")
  .regex(/^[0-9+()\-\s.]*$/, "Teléfono inválido")
  .optional()
  .default("");

function requireBranchForScopedRole<T extends { role: (typeof ROLES)[number]; branchId?: string }>(
  values: T,
  ctx: z.RefinementCtx,
) {
  const scoped = isBranchScopedRole(values.role);
  if (scoped && !values.branchId) {
    ctx.addIssue({
      code: "custom",
      path: ["branchId"],
      message: "Selecciona una sucursal para este rol",
    });
  }
}

export const createUserFormSchema = z
  .object({
    name: nameField,
    email: z
      .string()
      .trim()
      .min(1, "Correo es requerido")
      .pipe(z.email({ error: "Correo inválido" })),
    role: roleField,
    branchId: branchField,
    whatsappPhone: whatsappField,
  })
  .superRefine(requireBranchForScopedRole);
export type CreateUserFormValues = z.input<typeof createUserFormSchema>;

export const updateMembershipFormSchema = z
  .object({
    name: nameField,
    role: roleField,
    branchId: branchField,
    whatsappPhone: whatsappField,
  })
  .superRefine(requireBranchForScopedRole);
export type UpdateMembershipFormValues = z.input<typeof updateMembershipFormSchema>;

export const resetPasswordFormSchema = z
  .object({
    password: passwordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    path: ["confirm"],
    message: "Las contraseñas no coinciden",
  });
export type ResetPasswordFormValues = z.input<typeof resetPasswordFormSchema>;
