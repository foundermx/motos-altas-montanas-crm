import {
  getActiveStages,
  getCatalogOptions,
} from "@/features/catalogs/queries/get-catalog-options";
import {
  NewFollowUpButton,
  type FollowUpFormContext,
} from "@/features/follow-ups/components/follow-up-form-dialog";
import { closedLeadFollowUpMessage } from "@/features/follow-ups/services/follow-up-limits";
import { InteractionFormDialog } from "@/features/interactions/components/interaction-form-dialog";
import { earliestInteractionAt } from "@/features/interactions/schemas/interaction-schema";
import { getAssignableUsers } from "@/features/users/queries/get-assignable-users";
import { getDataScope } from "@/lib/permissions/scope";
import { requireTenantContext } from "@/lib/tenant/get-tenant-context";
import { tenantTimeZone } from "@/lib/utils/time-zone";

import type { ProspectDetail } from "../queries/get-prospect-detail";
import { CANCELLED_CATEGORY } from "../services/cancel-rules";
import { outcomeStageOffer } from "../services/stage-history-rules";

/**
 * The daily actions of a lead, in its header: "Registrar interacción" is the page's only primary
 * button, "Programar seguimiento" goes next to it. Render it only for actors who may edit the lead.
 */
export async function ProspectQuickActions({ prospect }: { prospect: ProspectDetail }) {
  const ctx = await requireTenantContext();
  const [types, outcomes, stages, assignees] = await Promise.all([
    getCatalogOptions(ctx, "interaction_type"),
    getCatalogOptions(ctx, "interaction_outcome"),
    getActiveStages(ctx),
    getAssignableUsers(ctx, prospect.branchId),
  ]);
  const current = stages.find((s) => s.id === prospect.stageId);
  const offerFor = (outcomeStageId: string | null) => {
    const to = current
      ? outcomeStageOffer(
          current,
          stages.find((s) => s.id === outcomeStageId),
        )
      : null;
    return to ? { id: to.id, name: to.name, cancels: to.category === CANCELLED_CATEGORY } : null;
  };
  const followUpContext: FollowUpFormContext = {
    prospectId: prospect.id,
    types: types.map((t) => ({ value: t.id, label: t.label })),
    assignees: assignees.map((u) => ({ value: u.id, label: u.name })),
    defaultAssigneeId:
      prospect.assignedUserId && assignees.some((u) => u.id === prospect.assignedUserId)
        ? prospect.assignedUserId
        : ctx.userId,
    assigneeLocked: getDataScope(ctx).kind === "own",
  };

  return (
    <>
      <InteractionFormDialog
        prospectId={prospect.id}
        earliestAt={earliestInteractionAt(prospect.createdAt, tenantTimeZone(ctx)).toISOString()}
        timeZone={tenantTimeZone(ctx)}
        types={types.map((t) => ({ id: t.id, label: t.label }))}
        outcomes={outcomes.map((o) => ({
          id: o.id,
          label: o.label,
          color: o.color,
          offer: offerFor(o.stageId),
        }))}
      />
      {closedLeadFollowUpMessage(prospect.stage) ? null : (
        <NewFollowUpButton context={followUpContext} />
      )}
    </>
  );
}
