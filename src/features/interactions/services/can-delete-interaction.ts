import { can, type Actor } from "@/lib/permissions/can";

/** Only the author or a `prospects:delete` holder (within scope) may remove an interaction. */
export function canDeleteInteraction(
  actor: Actor & { userId: string },
  interaction: { userId: string },
): boolean {
  return interaction.userId === actor.userId || can(actor, "prospects:delete");
}
