import { can, type Actor } from "@/lib/permissions/can";

/**
 * Deleting history is for managers and admins (`interactions:delete`), within the scope that let
 * them load the interaction. Sellers never delete, not even what they logged themselves.
 */
export function canDeleteInteraction(actor: Actor): boolean {
  return can(actor, "interactions:delete");
}
