import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireTenantContext } from "@/lib/tenant/get-tenant-context";

import { listProspectInteractions } from "../queries/list-prospect-interactions";
import { canDeleteInteraction } from "../services/can-delete-interaction";
import { InteractionsTimeline, type TimelineItem } from "./interactions-timeline";

/**
 * Interaction history of a prospect (M04B). Async Server Component: resolves the tenant
 * context itself and loads data through scope-enforced queries (`getProspectOrThrow`).
 */
export async function ProspectInteractionsSection({
  prospectId,
  canEdit,
}: {
  prospectId: string;
  canEdit: boolean;
}) {
  const ctx = await requireTenantContext();
  const rows = await listProspectInteractions(ctx, prospectId);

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
      </CardHeader>
      <CardContent>
        <InteractionsTimeline items={items} />
      </CardContent>
    </Card>
  );
}
