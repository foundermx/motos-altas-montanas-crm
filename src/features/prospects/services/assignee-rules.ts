import { AppError } from "@/lib/errors/app-error";

/** Every prospect has a responsible seller (no "sin asignar"): someone gets it in their digest. */
export const ASSIGNEE_REQUIRED = "Elige al vendedor responsable";

/** Sellers are always self-assigned; any other role must name the responsible seller. */
export function pickCreationAssignee(
  scope: { kind: "own" | "branch" | "tenant"; userId: string },
  requested: string | null | undefined,
): string {
  if (scope.kind === "own") {
    if (requested && requested !== scope.userId) {
      throw AppError.validation("Responsable inválido", {
        assignedUserId: ["Solo puedes asignarte prospectos a ti mismo"],
      });
    }
    return scope.userId;
  }
  if (!requested) {
    throw AppError.validation(ASSIGNEE_REQUIRED, { assignedUserId: [ASSIGNEE_REQUIRED] });
  }
  return requested;
}
