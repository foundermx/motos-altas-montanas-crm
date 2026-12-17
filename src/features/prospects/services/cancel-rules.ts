import type { PipelineStageCategory } from "@/db/schema/catalogs";
import { AppError } from "@/lib/errors/app-error";
import { can } from "@/lib/permissions/can";
import type { Role } from "@/lib/permissions/roles";

/** Category that means "lead cancelled / lost". Moving into it is a cancellation. */
export const CANCELLED_CATEGORY: PipelineStageCategory = "not_interested";
export const MIN_LOST_REASON_LENGTH = 10;
/** Shared by the dialog and the server: name the rule, a bare "Describe el motivo" did not. */
export const LOST_REASON_TOO_SHORT = `Escribe al menos ${MIN_LOST_REASON_LENGTH} caracteres`;

export function isCancellation(from: PipelineStageCategory, to: PipelineStageCategory): boolean {
  return to === CANCELLED_CATEGORY && from !== CANCELLED_CATEGORY;
}

export const CANCEL_FORBIDDEN_MESSAGE =
  "Solo el vendedor responsable o un gerente puede cancelar el prospecto";

/**
 * Who may cancel a lead: its responsible seller, or a manager / admin (`prospects:cancel_any`) for
 * any lead they can see, with or without a seller. The branch is already enforced: the lead was
 * loaded through `getProspectOrThrow`, so another branch's lead is NOT_FOUND before this runs.
 */
export function canCancel(
  actor: { userId: string; role: Role },
  prospect: { assignedUserId: string | null },
): boolean {
  return prospect.assignedUserId === actor.userId || can(actor, "prospects:cancel_any");
}

/**
 * Cancelling always takes a written reason (managers detect bad handling or fake leads from
 * these reasons); the stage change entry records who did it.
 */
export function assertCanCancel(
  actor: { userId: string; role: Role },
  prospect: { assignedUserId: string | null },
  reason: string | null | undefined,
): string {
  if (!canCancel(actor, prospect)) throw AppError.forbidden(CANCEL_FORBIDDEN_MESSAGE);
  const text = (reason ?? "").trim();
  if (text.length < MIN_LOST_REASON_LENGTH) {
    throw AppError.validation(`${LOST_REASON_TOO_SHORT} en el motivo de la cancelación`, {
      lostReason: [LOST_REASON_TOO_SHORT],
    });
  }
  return text;
}
