import { z } from "zod";

import { pipelineStageCategoryEnum } from "@/db/schema/catalogs";
import { requiredTrimmed, uuidSchema } from "@/lib/validation/common";

export const stageCategorySchema = z.enum(pipelineStageCategoryEnum.enumValues, {
  error: "Categoría inválida",
});

export const stageFieldsSchema = z.object({
  name: requiredTrimmed(80, "Nombre"),
  category: stageCategorySchema,
  isDefault: z.boolean().optional().default(false),
});

export const createStageSchema = stageFieldsSchema;
export type CreateStageInput = z.infer<typeof createStageSchema>;

export const updateStageSchema = stageFieldsSchema.extend({ id: uuidSchema });
export type UpdateStageInput = z.infer<typeof updateStageSchema>;

/** Full ordered list of stage ids of the tenant (active and inactive). */
export const reorderStagesSchema = z.object({
  ids: z.array(uuidSchema).min(1, "Lista vacía"),
});
export type ReorderStagesInput = z.infer<typeof reorderStagesSchema>;

export const setStageActiveSchema = z.object({
  id: uuidSchema,
  isActive: z.boolean(),
  /** Deactivating an open stage with leads: the open stage they go to. */
  moveToStageId: uuidSchema.nullable().optional(),
});
export type SetStageActiveInput = z.infer<typeof setStageActiveSchema>;

export const setDefaultStageSchema = z.object({ id: uuidSchema });
export type SetDefaultStageInput = z.infer<typeof setDefaultStageSchema>;

/** Client-side form values (react-hook-form). Strings + booleans only. */
export const stageFormSchema = z.object({
  name: z.string().trim().min(1, "Nombre es requerido").max(80),
  category: stageCategorySchema,
  isDefault: z.boolean(),
});
export type StageFormValues = z.input<typeof stageFormSchema>;
