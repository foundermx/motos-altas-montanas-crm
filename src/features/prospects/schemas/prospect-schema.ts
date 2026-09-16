import { z } from "zod";

import {
  optionalEmailSchema,
  optionalPhoneSchema,
  optionalTrimmed,
  requiredTrimmed,
  userIdSchema,
  uuidSchema,
} from "@/lib/validation/common";

/** Optional UUID that also accepts `""` from selects (normalized to `null`). */
const optionalUuid = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .pipe(uuidSchema.nullable())
  .nullable()
  .optional();

/** Optional Better Auth user id that also accepts `""` (normalized to `null`). */
const optionalUserId = z
  .string()
  .trim()
  .max(64)
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

export const MAX_PROSPECT_PRODUCTS = 20;

const productIdsSchema = z
  .array(uuidSchema)
  .max(MAX_PROSPECT_PRODUCTS, `Máximo ${MAX_PROSPECT_PRODUCTS} productos`)
  .default([])
  .transform((ids) => Array.from(new Set(ids)));

export const PHONE_OR_EMAIL_MESSAGE = "Captura al menos un teléfono o un correo";

/** Contact + commercial fields editable by users (shared by create/update). */
export const prospectFieldsSchema = z.object({
  firstName: requiredTrimmed(80, "Nombre"),
  lastName: optionalTrimmed(80),
  phone: optionalPhoneSchema,
  email: optionalEmailSchema,
  contactMethodId: optionalUuid,
  sourceId: optionalUuid,
  /** First id is the primary product of interest. */
  productIds: productIdsSchema,
  notes: optionalTrimmed(2000),
});

/** A prospect must be reachable: at least one of phone/email. */
export function hasPhoneOrEmail(v: { phone?: string | null; email?: string | null }): boolean {
  return Boolean(v.phone) || Boolean(v.email);
}

const phoneOrEmailRefinement = {
  message: PHONE_OR_EMAIL_MESSAGE,
  path: ["phone"] as string[],
};

export const createProspectSchema = prospectFieldsSchema
  .extend({
    /** Required for tenant-wide roles; ignored (pinned to ctx.branchId) for branch-scoped roles. */
    branchId: optionalUuid,
    /** Sellers are always self-assigned; other roles may leave it empty ("sin asignar"). */
    assignedUserId: optionalUserId,
    /** Defaults to the tenant's default stage. */
    stageId: optionalUuid,
  })
  .refine(hasPhoneOrEmail, phoneOrEmailRefinement);
export type CreateProspectInput = z.infer<typeof createProspectSchema>;

export const updateProspectSchema = prospectFieldsSchema
  .extend({ id: uuidSchema })
  .refine(hasPhoneOrEmail, phoneOrEmailRefinement);
export type UpdateProspectInput = z.infer<typeof updateProspectSchema>;

export const assignProspectSchema = z.object({
  id: uuidSchema,
  /** `null` = sin asignar. */
  assignedUserId: userIdSchema.nullable(),
});
export type AssignProspectInput = z.infer<typeof assignProspectSchema>;

export const transferProspectBranchSchema = z.object({
  id: uuidSchema,
  branchId: uuidSchema,
  /** Optional assignee valid for the *new* branch; otherwise the prospect is left unassigned. */
  assignedUserId: optionalUserId,
});
export type TransferProspectBranchInput = z.infer<typeof transferProspectBranchSchema>;

export const deleteProspectSchema = z.object({ id: uuidSchema });
export type DeleteProspectInput = z.infer<typeof deleteProspectSchema>;

/** Client-side form values (react-hook-form). Strings only; the server schema normalizes. */
export const prospectFormSchema = z
  .object({
    firstName: z.string().trim().min(1, "Nombre es requerido").max(80, "Máximo 80 caracteres"),
    lastName: z.string().trim().max(80, "Máximo 80 caracteres").optional().default(""),
    phone: z
      .string()
      .trim()
      .max(30, "Máximo 30 caracteres")
      .regex(/^[0-9+()\-\s.]*$/, "Teléfono inválido")
      .optional()
      .default(""),
    email: z
      .string()
      .trim()
      .optional()
      .default("")
      .refine((v) => v === "" || z.email().safeParse(v).success, "Correo inválido"),
    contactMethodId: z.string().optional().default(""),
    sourceId: z.string().optional().default(""),
    branchId: z.string().optional().default(""),
    assignedUserId: z.string().optional().default(""),
    stageId: z.string().optional().default(""),
    productIds: z.array(z.string()).max(MAX_PROSPECT_PRODUCTS).optional().default([]),
    notes: z.string().trim().max(2000, "Máximo 2000 caracteres").optional().default(""),
  })
  .refine(hasPhoneOrEmail, phoneOrEmailRefinement);
export type ProspectFormValues = z.input<typeof prospectFormSchema>;
