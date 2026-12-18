import {
  getActiveStages,
  getCatalogOptions,
} from "@/features/catalogs/queries/get-catalog-options";
import { CANCELLED_CATEGORY } from "@/features/prospects/services/cancel-rules";
import { outcomeStageOffer } from "@/features/prospects/services/stage-history-rules";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireTenantContext } from "@/lib/tenant/get-tenant-context";

import { tenantTimeZone } from "@/lib/utils/time-zone";

import { listProspectInteractions } from "../queries/list-prospect-interactions";
import { earliestInteractionAt } from "../schemas/interaction-schema";
import { canDeleteInteraction } from "../services/can-delete-interaction";
import { InteractionFormDialog } from "./interaction-form-dialog";
import { InteractionsTimeline, type TimelineItem } from "./interactions-timeline";

/**
 * Interaction history of a prospect (M04B). Async Server Component: resolves the tenant
 * context itself and loads data through scope-enforced queries (`getProspectOrThrow`).
 */
export async function ProspectInteractionsSection({
  prospectId,
  createdAt,
  stageId,
  canEdit,
}: {
  prospectId: string;
  /** Alta of the prospect: no interaction may be dated before its day. */
  createdAt: Date;
  /** Current stage: an outcome that leads further along offers "Mover a <etapa>". */
  stageId: string;
  canEdit: boolean;
}) {
  const ctx = await requireTenantContext();
  const [rows, types, outcomes, stages] = await Promise.all([
    listProspectInteractions(ctx, prospectId),
    canEdit ? getCatalogOptions(ctx, "interaction_type") : Promise.resolve([]),
    canEdit ? getCatalogOptions(ctx, "interaction_outcome") : Promise.resolve([]),
    canEdit ? getActiveStages(ctx) : Promise.resolve([]),
  ]);
  const current = stages.find((s) => s.id === stageId);
  const offerFor = (outcomeStageId: string | null) => {
    const to = current
      ? outcomeStageOffer(
          current,
          stages.find((s) => s.id === outcomeStageId),
        )
      : null;
    return to ? { id: to.id, name: to.name, cancels: to.category === CANCELLED_CATEGORY } : null;
  };

  const items: TimelineItem[] = rows.map((r) => ({
    id: r.id,
    typeLabel: r.typeLabel,
    outcomeLabel: r.outcomeLabel,
    outcomeColor: r.outcomeColor,
    userName: r.userName,
    userImage: r.userImage,
    occurredAt: r.occurredAt,
    notes: r.notes,
    canDelete: canEdit && canDeleteInteraction(ctx),
  }));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Interacciones
          <Badge variant="secondary" className="tabular-nums">
            {items.length}
          </Badge>
        </CardTitle>
        {canEdit ? (
          <CardAction>
            <InteractionFormDialog
              prospectId={prospectId}
              earliestAt={earliestInteractionAt(createdAt, tenantTimeZone(ctx)).toISOString()}
              timeZone={tenantTimeZone(ctx)}
              types={types.map((t) => ({ id: t.id, label: t.label }))}
              outcomes={outcomes.map((o) => ({
                id: o.id,
                label: o.label,
                color: o.color,
                offer: offerFor(o.stageId),
              }))}
            />
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent>
        <InteractionsTimeline items={items} />
      </CardContent>
    </Card>
  );
}
