import type { PipelineStageCategory } from "@/db/schema/catalogs";
import { AppError } from "@/lib/errors/app-error";

/** Category that means "lead cancelled / lost". Moving into it is a cancellation. */
export const CANCELLED_CATEGORY: PipelineStageCategory = "not_interested";
export const MIN_LOST_REASON_LENGTH = 10;

export function isCancellation(from: PipelineStageCategory, to: PipelineStageCategory): boolean {
  return to === CANCELLED_CATEGORY && from !== CANCELLED_CATEGORY;
}

/**
 * Only the seller responsible for the lead may cancel it, and always with a written reason
 * (managers detect bad handling or fake leads from these reasons). Managers can reassign or,
 * after the inactivity minimum, delete — never cancel on the seller's behalf.
 */
export function assertCanCancel(
  actorUserId: string,
  prospect: { assignedUserId: string | null },
  reason: string | null | undefined,
): string {
  if (!prospect.assignedUserId || prospect.assignedUserId !== actorUserId) {
    throw AppError.forbidden("Solo el vendedor responsable puede cancelar el prospecto");
  }
  const text = (reason ?? "").trim();
  if (text.length < MIN_LOST_REASON_LENGTH) {
    throw AppError.validation("Escribe el motivo de la cancelación", {
      lostReason: [`Describe el motivo (mínimo ${MIN_LOST_REASON_LENGTH} caracteres)`],
    });
  }
  return text;
}
