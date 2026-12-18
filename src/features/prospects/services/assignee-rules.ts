import { AppError } from "@/lib/errors/app-error";

/** "4 vencidos" / "1 vencido". */
export function overdueLabel(overdue: number): string {
  return overdue === 1 ? "1 vencido" : `${overdue} vencidos`;
}

/** Seller picker entry: the name plus the overdue follow-ups that block them (43). */
export function assigneeLabel(a: { name: string; overdue?: number }): string {
  return a.overdue ? `${a.name} · ${overdueLabel(a.overdue)}` : a.name;
}

/**
 * Shown before saving when the chosen seller is blocked by overdue follow-ups: a manager may still
 * assign (user decision 2026-12-17); the server records it in the history (`blockedAssigneeAudit`).
 */
export function blockedAssigneeWarning(a: { name: string; overdue?: number } | undefined) {
  if (!a?.overdue) return null;
  return `${a.name} tiene ${overdueLabel(a.overdue)}: no puede registrar prospectos hasta ponerse al día. Puedes asignárselo; quedará en el historial.`;
}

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
