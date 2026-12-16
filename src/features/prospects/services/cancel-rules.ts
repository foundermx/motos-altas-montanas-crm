import type { PipelineStageCategory } from "@/db/schema/catalogs";
import { AppError } from "@/lib/errors/app-error";

/** Category that means "lead cancelled / lost". Moving into it is a cancellation. */
export const CANCELLED_CATEGORY: PipelineStageCategory = "not_interested";
export const MIN_LOST_REASON_LENGTH = 10;
/** Shared by the dialog and the server: name the rule, a bare "Describe el motivo" did not. */
export const LOST_REASON_TOO_SHORT = `Escribe al menos ${MIN_LOST_REASON_LENGTH} caracteres`;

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
    throw AppError.validation(`${LOST_REASON_TOO_SHORT} en el motivo de la cancelación`, {
      lostReason: [LOST_REASON_TOO_SHORT],
    });
  }
  return text;
}
