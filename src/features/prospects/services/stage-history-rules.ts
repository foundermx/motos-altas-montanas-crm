import type { PipelineStageCategory } from "@/db/schema/catalogs";

/**
 * A lead only moves ahead with history behind it (pure; shared by the server, the pipeline board
 * and the interaction form):
 *  - leaving a Nuevo stage, by any route, needs at least one logged interaction;
 *  - an interaction outcome may point at a stage ("Lleva a la etapa" in Catálogos); the form offers
 *    that stage when it is further along an open lead's pipeline. Sales and cancellations are left
 *    out: they need their own data (down payment, written reason).
 */
export const NEW_CATEGORY = "new" satisfies PipelineStageCategory;
export const NEEDS_INTERACTION_MESSAGE =
  "Registra al menos una interacción antes de sacar al prospecto de Nuevo";

export function leavesNewWithoutHistory(
  from: PipelineStageCategory,
  to: PipelineStageCategory,
  interactionCount: number,
): boolean {
  return from === NEW_CATEGORY && to !== NEW_CATEGORY && interactionCount === 0;
}

/**
 * A lead registered past Nuevo was already contacted: the alta logs that first contact as an
 * interaction (type + outcome), so no lead leaves Nuevo without history, not even at birth.
 */
export function needsFirstInteraction(category: PipelineStageCategory): boolean {
  return category !== NEW_CATEGORY;
}
export const FIRST_INTERACTION_TYPE_REQUIRED = "Tipo de la primera interacción es requerido";
export const FIRST_INTERACTION_OUTCOME_REQUIRED =
  "Resultado de la primera interacción es requerido";

/** ...and that first interaction, logged at registration, is its last contact. */
export function initialLastContactAt(category: PipelineStageCategory, now: Date): Date | null {
  return needsFirstInteraction(category) ? now : null;
}

/** Stage categories an interaction outcome may lead to. */
export const OUTCOME_STAGE_CATEGORIES: readonly PipelineStageCategory[] = [
  "contacted",
  "interested",
  "follow_up",
];

type StagePosition = {
  id: string;
  category: PipelineStageCategory;
  sortOrder: number;
  isActive: boolean;
};

/** The outcome's stage when it is active and further along the pipeline of an open lead. */
export function outcomeStageOffer<T extends StagePosition>(
  current: StagePosition,
  target: T | null | undefined,
): T | null {
  if (!target?.isActive || !OUTCOME_STAGE_CATEGORIES.includes(target.category)) return null;
  if (!OUTCOME_STAGE_CATEGORIES.includes(current.category) && current.category !== NEW_CATEGORY) {
    return null;
  }
  return target.sortOrder > current.sortOrder ? target : null;
}
