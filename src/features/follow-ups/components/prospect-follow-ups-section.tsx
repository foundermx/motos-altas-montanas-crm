import { CalendarCheck } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { getCatalogOptions } from "@/features/catalogs/queries/get-catalog-options";
import { getStageRowOrThrow } from "@/features/catalogs/queries/get-stage-or-throw";
import { getProspectOrThrow } from "@/features/prospects/queries/get-prospect-or-throw";
import { getAssignableUsers } from "@/features/users/queries/get-assignable-users";
import { getDataScope } from "@/lib/permissions/scope";
import { requireTenantContext } from "@/lib/tenant/get-tenant-context";

import { overdueCutoff } from "../queries/count-overdue-follow-ups";
import { listProspectFollowUps } from "../queries/list-prospect-follow-ups";
import { isOverdue } from "../services/bucket-follow-ups";
import {
  closedLeadFollowUpMessage,
  isOverdueLocked,
  overdueReschedulesLeft,
  tenantFollowUpRescheduleDays,
} from "../services/follow-up-limits";
import { NewFollowUpButton, type FollowUpFormContext } from "./follow-up-form-dialog";
import { InteractionTypesProvider } from "./interaction-types-context";
import { FollowUpItem, type FollowUpItemData } from "./follow-up-item";

/**
 * Follow-ups of a prospect (M06). Async Server Component: resolves the tenant context itself
 * and loads data through scope-enforced queries (`getProspectOrThrow`).
 */
export async function ProspectFollowUpsSection({
  prospectId,
  canEdit,
}: {
  prospectId: string;
  canEdit: boolean;
}) {
  const ctx = await requireTenantContext();
  const prospect = await getProspectOrThrow(ctx, prospectId);
  const [rows, types, assignees, stage] = await Promise.all([
    listProspectFollowUps(ctx, prospectId),
    canEdit ? getCatalogOptions(ctx, "interaction_type") : Promise.resolve([]),
    canEdit ? getAssignableUsers(ctx, prospect.branchId) : Promise.resolve([]),
    getStageRowOrThrow(ctx, prospect.stageId),
  ]);
  const closed = closedLeadFollowUpMessage(stage);

  const now = new Date();
  const formContext: FollowUpFormContext | null = canEdit
    ? {
        prospectId,
        types: types.map((t) => ({ value: t.id, label: t.label })),
        assignees: assignees.map((u) => ({ value: u.id, label: u.name })),
        defaultAssigneeId:
          prospect.assignedUserId && assignees.some((u) => u.id === prospect.assignedUserId)
            ? prospect.assignedUserId
            : ctx.userId,
        assigneeLocked: getDataScope(ctx).kind === "own",
      }
    : null;

  const cutoff = overdueCutoff(ctx, now);
  const rescheduleMaxDays = tenantFollowUpRescheduleDays(ctx.tenant.settings);
  const items: FollowUpItemData[] = rows.map((r) => ({
    id: r.id,
    title: r.title,
    status: r.status,
    dueAt: r.dueAt,
    completedAt: r.completedAt,
    notes: r.notes,
    typeId: r.typeId,
    typeLabel: r.typeLabel,
    assignedUserId: r.assignedUserId,
    assignedUserName: r.assignedUserName,
    assignedUserImage: r.assignedUserImage,
    isOverdue: r.status === "pending" && isOverdue(r.dueAt, now),
    canManage: canEdit,
    overdueLocked: isOverdueLocked(ctx, r, cutoff),
    rescheduleMaxDays,
    overdueReschedulesLeft: overdueReschedulesLeft(r.overdueRescheduleCount),
  }));
  const pendingItems = items.filter((i) => i.status === "pending");
  const doneItems = items.filter((i) => i.status !== "pending");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Seguimientos
          <Badge variant="secondary" className="tabular-nums">
            {pendingItems.length}
          </Badge>
        </CardTitle>
        {formContext && !closed ? (
          <CardAction>
            <NewFollowUpButton context={formContext} />
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {pendingItems.length === 0 ? (
          <EmptyState
            icon={CalendarCheck}
            title="Sin seguimientos pendientes"
            description={
              closed ?? (canEdit ? "Programa la siguiente acción con este prospecto." : undefined)
            }
            className="py-6"
          />
        ) : (
          <InteractionTypesProvider types={formContext?.types ?? []}>
            <ul className="flex flex-col gap-2.5">
              {pendingItems.map((item) => (
                <FollowUpItem key={item.id} item={item} formContext={formContext} />
              ))}
            </ul>
          </InteractionTypesProvider>
        )}
        {doneItems.length > 0 ? (
          <Collapsible>
            <CollapsibleTrigger className="text-muted-foreground text-sm hover:underline">
              Ver {doneItems.length} completados/cancelados
            </CollapsibleTrigger>
            <CollapsibleContent>
              <ul className="mt-2 flex flex-col gap-2">
                {doneItems.map((item) => (
                  <FollowUpItem key={item.id} item={item} formContext={null} compact />
                ))}
              </ul>
            </CollapsibleContent>
          </Collapsible>
        ) : null}
      </CardContent>
    </Card>
  );
}
