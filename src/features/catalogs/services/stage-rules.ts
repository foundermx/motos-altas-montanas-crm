import type { PipelineStageCategory } from "@/db/schema/catalogs";
import { AppError } from "@/lib/errors/app-error";

/** Where a lead's way ends: sold or lost. Every other category is an open stage. */
export function isClosingCategory(category: PipelineStageCategory): boolean {
  return category === "converted" || category === "not_interested";
}

/** Minimal shape the rules need; satisfied by `PipelineStage` and `StageOption`. */
export type StageLike = { id: string; name: string; isDefault: boolean; isActive: boolean };

/**
 * Pure invariants of the pipeline stage catalog (unit-tested, no DB):
 *  - exactly one active default stage per tenant
 *  - the default stage cannot be deactivated
 *  - at least one active stage must remain
 *  - a default stage must be active
 * Every check throws `AppError.businessRule` so `runAction` returns a readable message.
 */

export function assertCanDeactivateStage(stages: readonly StageLike[], stageId: string): void {
  const stage = stages.find((s) => s.id === stageId);
  if (!stage) throw AppError.notFound("Etapa");
  if (!stage.isActive) return;
  if (stage.isDefault) {
    throw AppError.businessRule(
      "No puedes desactivar la etapa por defecto. Marca otra etapa como predeterminada primero.",
    );
  }
  const remainingActive = stages.filter((s) => s.isActive && s.id !== stageId).length;
  if (remainingActive === 0) {
    throw AppError.businessRule("Debe quedar al menos una etapa activa.");
  }
}

export function assertCanBeDefault(stage: StageLike): void {
  if (!stage.isActive) {
    throw AppError.businessRule("La etapa por defecto debe estar activa. Actívala primero.");
  }
}

/**
 * Editing a stage may set `isDefault` but never clear it directly: the only way to change
 * the default is to promote another stage (which demotes the current one atomically).
 */
export function assertDefaultFlagChange(before: StageLike, nextIsDefault: boolean): void {
  if (before.isDefault && !nextIsDefault) {
    throw AppError.businessRule(
      "Para cambiar la etapa por defecto, marca otra etapa como predeterminada.",
    );
  }
  if (!before.isDefault && nextIsDefault) assertCanBeDefault(before);
}

/** The reorder payload must be a permutation of every stage id of the tenant. */
export function assertValidReorder(
  existingIds: readonly string[],
  orderedIds: readonly string[],
): void {
  const unique = new Set(orderedIds);
  if (unique.size !== orderedIds.length) {
    throw AppError.validation("La lista contiene ids repetidos", { ids: ["Ids repetidos"] });
  }
  const existing = new Set(existingIds);
  if (unique.size !== existing.size || [...unique].some((id) => !existing.has(id))) {
    throw AppError.validation("La lista de orden no coincide con las etapas actuales", {
      ids: ["Recarga la página e inténtalo de nuevo"],
    });
  }
}

/** Sort orders are spaced by 10 (same convention as tenant provisioning). */
export function sortOrderFor(index: number): number {
  return (index + 1) * 10;
}

/** Ids that would be demoted when `stageId` becomes the default. */
export function otherDefaultIds(stages: readonly StageLike[], stageId: string): string[] {
  return stages.filter((s) => s.isDefault && s.id !== stageId).map((s) => s.id);
}
