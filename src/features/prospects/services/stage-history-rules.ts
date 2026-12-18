import type { PipelineStageCategory } from "@/db/schema/catalogs";

import { CANCELLED_CATEGORY, MIN_LOST_REASON_LENGTH } from "./cancel-rules";

/**
 * A lead only moves ahead with history behind it (pure; shared by the server, the pipeline board
 * and the interaction form):
 *  - every stage past Nuevo except cancelling, by any route, needs at least one interaction with
 *    contact (an outcome leading to Nuevo, like "No contestó", is an attempt, not contact);
 *  - an interaction outcome may point at a stage ("Lleva a la etapa" in Catálogos); the form offers
 *    that stage when it is further along an open lead's pipeline, or the cancellation stage (with
 *    its written reason). Sales are left out: they need their own data (down payment…).
 */
export const NEW_CATEGORY = "new" satisfies PipelineStageCategory;
export const NEEDS_CONTACT_MESSAGE =
  "Registra al menos una interacción en la que sí hubo contacto antes de mover al prospecto a esta etapa";

/** Stages that need an interaction with contact behind them: all but Nuevo and cancelling. */
export function needsContact(to: PipelineStageCategory): boolean {
  return to !== NEW_CATEGORY && to !== CANCELLED_CATEGORY;
}

export function advancesWithoutContact(to: PipelineStageCategory, contactCount: number): boolean {
  return needsContact(to) && contactCount === 0;
}

/**
 * Nuevo means "not contacted yet": sending back a lead that was contacted asks for a written
 * reason (it stays in the stage change entry). Same rule for the detail, "Mover a" and drag.
 */
export function backToNewNeedsReason(
  from: PipelineStageCategory,
  to: PipelineStageCategory,
  hasContact: boolean,
): boolean {
  return from !== NEW_CATEGORY && to === NEW_CATEGORY && hasContact;
}
export const MIN_BACK_TO_NEW_REASON_LENGTH = MIN_LOST_REASON_LENGTH;
export const BACK_TO_NEW_REASON_MESSAGE = `Escribe por qué regresa a Nuevo (al menos ${MIN_BACK_TO_NEW_REASON_LENGTH} caracteres)`;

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
/** An outcome leading to Nuevo ("No contestó") is an attempt: the lead can only start in Nuevo. */
export const NO_CONTACT_OUTCOME_MESSAGE =
  "Con ese resultado no hubo contacto: regístralo en Nuevo o elige otro resultado";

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
