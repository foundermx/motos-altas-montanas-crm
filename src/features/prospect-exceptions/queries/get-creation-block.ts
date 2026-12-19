import "server-only";

import type { FollowUpItemData } from "@/features/follow-ups/components/follow-up-item";
import { listAgenda } from "@/features/follow-ups/queries/list-agenda";
import { agendaFiltersSchema } from "@/features/follow-ups/schemas/follow-up-schema";
import { agendaItemData } from "@/features/follow-ups/services/agenda-item-data";
import type { ContactCatalog } from "@/features/interactions/components/contact-catalog-context";
import { getContactCatalog } from "@/features/interactions/queries/get-contact-catalog";
import { can } from "@/lib/permissions/can";
import type { TenantContext } from "@/lib/tenant/types";

import { getCreationGate } from "../services/creation-gate";

/** Why the seller can't register prospects, with the overdue follow-ups they can complete there. */
export type CreationBlock = {
  overdue: number;
  /** ISO date of a request already waiting for approval. */
  pendingRequestAt: string | null;
  followUps: FollowUpItemData[];
  catalog: ContactCatalog;
};

export async function getCreationBlock(ctx: TenantContext): Promise<CreationBlock | null> {
  if (!can(ctx, "prospects:create")) return null;
  const gate = await getCreationGate(ctx);
  if (gate.kind !== "blocked") return null;
  const now = new Date();
  const [agenda, catalog] = await Promise.all([
    listAgenda(
      ctx,
      agendaFiltersSchema.parse({ status: "overdue", assignedUserId: ctx.userId }),
      now,
    ),
    getContactCatalog(ctx),
  ]);
  return {
    overdue: gate.overdue,
    pendingRequestAt: gate.pendingRequest?.createdAt.toISOString() ?? null,
    followUps: agenda.items.map((r) => agendaItemData(ctx, r, now)),
    catalog,
  };
}
