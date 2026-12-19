import { z } from "zod";

import { catalogTypeEnum } from "@/db/schema/catalogs";
import { requiredTrimmed, uuidSchema } from "@/lib/validation/common";

export const catalogTypeSchema = z.enum(catalogTypeEnum.enumValues, { error: "Catálogo inválido" });

export const catalogItemFieldsSchema = z.object({
  type: catalogTypeSchema,
  label: requiredTrimmed(80, "Etiqueta"),
  /** Outcomes only ("Lleva a la etapa"): "" or absent → null. Ignored for other types. */
  stageId: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .pipe(uuidSchema.nullable())
    .nullable()
    .optional(),
});

export const createCatalogItemSchema = catalogItemFieldsSchema;
export type CreateCatalogItemInput = z.infer<typeof createCatalogItemSchema>;

export const updateCatalogItemSchema = catalogItemFieldsSchema.extend({ id: uuidSchema });
export type UpdateCatalogItemInput = z.infer<typeof updateCatalogItemSchema>;

/** Full ordered list of item ids of one type (active and inactive). */
export const reorderCatalogItemsSchema = z.object({
  type: catalogTypeSchema,
  ids: z.array(uuidSchema).min(1, "Lista vacía"),
});
export type ReorderCatalogItemsInput = z.infer<typeof reorderCatalogItemsSchema>;

export const setCatalogItemActiveSchema = z.object({
  type: catalogTypeSchema,
  id: uuidSchema,
  isActive: z.boolean(),
});
export type SetCatalogItemActiveInput = z.infer<typeof setCatalogItemActiveSchema>;

/** Client-side form values (react-hook-form). Strings only; the server schema normalizes. */
export const catalogItemFormSchema = z.object({
  label: z.string().trim().min(1, "Etiqueta es requerida").max(80),
  stageId: z.string().optional().default(""),
});
export type CatalogItemFormValues = z.input<typeof catalogItemFormSchema>;
