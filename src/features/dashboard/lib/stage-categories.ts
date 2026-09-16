import type { PipelineStageCategory } from "@/db/schema/catalogs";

/** Funnel order (semantic categories, never stage names). `not_interested` is reported apart as "perdidos". */
export const FUNNEL_CATEGORIES = [
  "new",
  "contacted",
  "interested",
  "follow_up",
  "converted",
] as const satisfies readonly PipelineStageCategory[];

export const STAGE_CATEGORY_LABELS: Record<PipelineStageCategory, string> = {
  new: "Nuevos",
  contacted: "Contactados",
  interested: "Interesados",
  follow_up: "En seguimiento",
  converted: "Convertidos",
  not_interested: "Perdidos",
};
