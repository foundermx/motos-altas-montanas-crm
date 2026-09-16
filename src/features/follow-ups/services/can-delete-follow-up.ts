import { can, type Actor } from "@/lib/permissions/can";

/** Creator, assignee or a `prospects:delete` holder (within scope) may delete a follow-up. */
export function canDeleteFollowUp(
  actor: Actor & { userId: string },
  followUp: { createdByUserId: string | null; assignedUserId: string },
): boolean {
  return (
    followUp.createdByUserId === actor.userId ||
    followUp.assignedUserId === actor.userId ||
    can(actor, "prospects:delete")
  );
}
