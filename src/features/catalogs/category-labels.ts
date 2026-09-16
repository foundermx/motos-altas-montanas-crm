import type { PipelineStageCategory } from "@/db/schema/catalogs";

/** Spanish labels for the fixed semantic categories of pipeline stages (safe for client use). */
export const CATEGORY_LABELS: Record<PipelineStageCategory, string> = {
  new: "Nuevo",
  contacted: "Contactado",
  interested: "Interesado",
  follow_up: "En seguimiento",
  not_interested: "No interesado",
  converted: "Convertido",
};

export const CATEGORY_OPTIONS = (Object.keys(CATEGORY_LABELS) as PipelineStageCategory[]).map(
  (value) => ({ value, label: CATEGORY_LABELS[value] }),
);
