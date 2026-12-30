import { can } from "@/lib/permissions/can";
import type { Role } from "@/lib/permissions/roles";
import { memberCoversBranch } from "@/lib/permissions/scope";

/**
 * Whose lead a repeated phone is, seen from the NEW lead's assignee: "own" if any live lead with
 * that phone is theirs (nothing to agree on: they already have it), "other" if all belong to
 * someone else or to nobody.
 */
export function phoneDuplicateOwner(
  assigneeUserId: string | null,
  matches: { assignedUserId: string | null }[],
): "none" | "own" | "other" {
  if (matches.length === 0) return "none";
  if (assigneeUserId && matches.some((m) => m.assignedUserId === assigneeUserId)) return "own";
  return "other";
}

/**
 * Who may press «Llegamos a un acuerdo»: an authorizer whose reach includes the ORIGINAL lead's
 * branch (Director, Supervisor, or that branch's manager).
 */
export function canAgreeOnDuplicate(
  actor: { role: Role; branchId: string | null },
  existingBranchId: string,
): boolean {
  return (
    can(actor, "prospects:authorize_exception") && memberCoversBranch(actor, existingBranchId)
  );
}

/** Authorizers who cover any of the involved branches (original + new lead), minus the actor. */
export function duplicateNoticeRecipients(
  members: { userId: string; role: Role; branchId: string | null }[],
  actorUserId: string,
  branchIds: (string | null)[],
): string[] {
  return members
    .filter((m) => m.userId !== actorUserId && branchIds.some((b) => memberCoversBranch(m, b)))
    .map((m) => m.userId);
}

export const DUPLICATE_BLOCKED_MESSAGE =
  "Este cliente ya lo atiende otro vendedor. Avisamos a los gerentes; podrás registrarlo cuando lleguen a un acuerdo.";

/** The authorizers' notice of a request is tied to it, so deciding it rewrites every copy. */
export const DUPLICATE_REQUESTED_KIND = "duplicate_requested";

export function duplicateNoticeKey(requestId: string): string {
  return `duplicate:${requestId}`;
}
