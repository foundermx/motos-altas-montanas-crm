import "server-only";

import { getCatalogOptions } from "@/features/catalogs/queries/get-catalog-options";
import type { FollowUpItemData } from "@/features/follow-ups/components/follow-up-item";
import { listAgenda } from "@/features/follow-ups/queries/list-agenda";
import { agendaFiltersSchema } from "@/features/follow-ups/schemas/follow-up-schema";
import { agendaItemData } from "@/features/follow-ups/services/agenda-item-data";
import type { SelectOption } from "@/components/shared/option-select";
import { can } from "@/lib/permissions/can";
import type { TenantContext } from "@/lib/tenant/types";

import { getCreationGate } from "../services/creation-gate";

/** Why the seller can't register prospects, with the overdue follow-ups they can complete there. */
export type CreationBlock = {
  overdue: number;
  /** ISO date of a request already waiting for approval. */
  pendingRequestAt: string | null;
  followUps: FollowUpItemData[];
  interactionTypes: SelectOption[];
};

export async function getCreationBlock(ctx: TenantContext): Promise<CreationBlock | null> {
  if (!can(ctx, "prospects:create")) return null;
  const gate = await getCreationGate(ctx);
  if (gate.kind !== "blocked") return null;
  const now = new Date();
  const [agenda, types] = await Promise.all([
    listAgenda(
      ctx,
      agendaFiltersSchema.parse({ status: "overdue", assignedUserId: ctx.userId }),
      now,
    ),
    getCatalogOptions(ctx, "interaction_type"),
  ]);
  return {
    overdue: gate.overdue,
    pendingRequestAt: gate.pendingRequest?.createdAt.toISOString() ?? null,
    followUps: agenda.items.map((r) => agendaItemData(ctx, r, now)),
    interactionTypes: types.map((t) => ({ value: t.id, label: t.label })),
  };
}
