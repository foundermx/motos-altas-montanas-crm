import type { PipelineStageCategory } from "@/db/schema/catalogs";

import { CANCELLED_CATEGORY } from "./cancel-rules";

/**
 * A lead only moves ahead with history behind it (pure; shared by the server, the pipeline board
 * and the interaction form):
 *  - leaving a Nuevo stage, by any route, needs at least one logged interaction;
 *  - an interaction outcome may point at a stage ("Lleva a la etapa" in Catálogos); the form offers
 *    that stage when it is further along an open lead's pipeline, or the cancellation stage (with
 *    its written reason). Sales are left out: they need their own data (down payment…).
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

/** Stages an outcome moves an open lead forward to. */
const FORWARD_CATEGORIES: readonly PipelineStageCategory[] = [
  "contacted",
  "interested",
  "follow_up",
];
const OPEN_CATEGORIES: readonly PipelineStageCategory[] = [NEW_CATEGORY, ...FORWARD_CATEGORIES];

/**
 * Stage categories an interaction outcome may lead to. Nuevo marks an attempt without contact
 * ("No contestó"): it never moves the lead and never counts to leave Nuevo.
 */
export const OUTCOME_STAGE_CATEGORIES: readonly PipelineStageCategory[] = [
  ...OPEN_CATEGORIES,
  CANCELLED_CATEGORY,
];

type StagePosition = {
  id: string;
  category: PipelineStageCategory;
  sortOrder: number;
  isActive: boolean;
};

/**
 * The outcome's stage for an open lead: the cancellation stage (the form then asks the reason) or
 * a stage further along the pipeline. Never backwards, never a sale.
 */
export function outcomeStageOffer<T extends StagePosition>(
  current: StagePosition,
  target: T | null | undefined,
): T | null {
  if (!target?.isActive || !OPEN_CATEGORIES.includes(current.category)) return null;
  if (target.category === CANCELLED_CATEGORY) return target;
  if (!FORWARD_CATEGORIES.includes(target.category)) return null;
  return target.sortOrder > current.sortOrder ? target : null;
}
