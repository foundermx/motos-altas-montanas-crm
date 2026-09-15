import { z } from "zod";

import {
  optionalPhoneSchema,
  optionalTrimmed,
  requiredTrimmed,
  uuidSchema,
} from "@/lib/validation/common";

export const branchFieldsSchema = z.object({
  name: requiredTrimmed(120, "Nombre"),
  code: optionalTrimmed(20),
  address: optionalTrimmed(300),
  city: optionalTrimmed(120),
  phone: optionalPhoneSchema,
});

export const createBranchSchema = branchFieldsSchema;
export type CreateBranchInput = z.infer<typeof createBranchSchema>;

export const updateBranchSchema = branchFieldsSchema.extend({ id: uuidSchema });
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;

export const setBranchActiveSchema = z.object({ id: uuidSchema, isActive: z.boolean() });
export type SetBranchActiveInput = z.infer<typeof setBranchActiveSchema>;

/** Client-side form values (react-hook-form). Strings only; the server schema normalizes. */
export const branchFormSchema = z.object({
  name: z.string().trim().min(1, "Nombre es requerido").max(120),
  code: z.string().trim().max(20).optional().default(""),
  address: z.string().trim().max(300).optional().default(""),
  city: z.string().trim().max(120).optional().default(""),
  phone: z.string().trim().max(30).optional().default(""),
});
export type BranchFormValues = z.input<typeof branchFormSchema>;
