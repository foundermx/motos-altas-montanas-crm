import {
  NewFollowUpButton,
  type FollowUpFormContext,
} from "@/features/follow-ups/components/follow-up-form-dialog";
import { closedLeadFollowUpMessage } from "@/features/follow-ups/services/follow-up-limits";
import { ContactCatalogProvider } from "@/features/interactions/components/contact-catalog-context";
import { InteractionFormDialog } from "@/features/interactions/components/interaction-form-dialog";
import { getContactCatalog } from "@/features/interactions/queries/get-contact-catalog";
import { earliestInteractionAt } from "@/features/interactions/schemas/interaction-schema";
import { getAssignableUsers } from "@/features/users/queries/get-assignable-users";
import { getDataScope } from "@/lib/permissions/scope";
import { requireTenantContext } from "@/lib/tenant/get-tenant-context";
import { fullName } from "@/lib/utils/format";
import { tenantTimeZone } from "@/lib/utils/time-zone";

import type { ProspectDetail } from "../queries/get-prospect-detail";

/**
 * The daily actions of a lead, in its header: "Registrar interacción" is the page's only primary
 * button, "Programar seguimiento" goes next to it. Render it only for actors who may edit the lead.
 */
export async function ProspectQuickActions({ prospect }: { prospect: ProspectDetail }) {
  const ctx = await requireTenantContext();
  const [catalog, assignees] = await Promise.all([
    getContactCatalog(ctx),
    getAssignableUsers(ctx, prospect.branchId),
  ]);
  const followUpContext: FollowUpFormContext = {
    prospectId: prospect.id,
    types: catalog.types.map((t) => ({ value: t.id, label: t.label })),
    assignees: assignees.map((u) => ({ value: u.id, label: u.name })),
    defaultAssigneeId:
      prospect.assignedUserId && assignees.some((u) => u.id === prospect.assignedUserId)
        ? prospect.assignedUserId
        : ctx.userId,
    assigneeLocked: getDataScope(ctx).kind === "own",
  };

  return (
    <ContactCatalogProvider catalog={catalog}>
      <InteractionFormDialog
        prospectId={prospect.id}
        prospectName={fullName(prospect.firstName, prospect.lastName)}
        stageId={prospect.stageId}
        earliestAt={earliestInteractionAt(prospect.createdAt, tenantTimeZone(ctx)).toISOString()}
      />
      {closedLeadFollowUpMessage(prospect.stage) ? null : (
        <NewFollowUpButton context={followUpContext} />
      )}
    </ContactCatalogProvider>
  );
}
