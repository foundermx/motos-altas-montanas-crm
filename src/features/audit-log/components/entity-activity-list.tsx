import { History } from "lucide-react";

import { UserAvatar } from "@/components/shared/user-avatar";
import type { ActivityEntityType } from "@/lib/audit/record-activity";
import { can } from "@/lib/permissions/can";
import { requireTenantContext } from "@/lib/tenant/get-tenant-context";
import { formatDateTime, formatRelative } from "@/lib/utils/format";

import { actionLabel, automaticNote } from "../action-labels";
import { getEntityActivity } from "../queries/list-activity";
import { ActivityChangesSummary } from "./activity-changes";

type Props = {
  entityType: ActivityEntityType;
  entityId: string;
  limit?: number;
  className?: string;
};

/**
 * Compact audit timeline for ONE entity (Server Component). Resolves the tenant context and
 * scope itself; renders nothing when the actor lacks `activity_log:view`.
 *
 * The host page must have loaded the entity through its scoped loader (e.g. `getProspectOrThrow`)
 * before embedding this — see `getEntityActivity`.
 */
export async function EntityActivityList({ entityType, entityId, limit = 20, className }: Props) {
  const ctx = await requireTenantContext();
  if (!can(ctx, "activity_log:view")) return null;

  const items = await getEntityActivity(ctx, entityType, entityId, limit);

  return (
    <section className={className} aria-label="Historial de actividad">
      <h3 className="mb-2 flex items-center gap-1.5 font-medium">
        <History className="text-muted-foreground size-5" />
        Historial
      </h3>
      {items.length === 0 ? (
        <p className="text-muted-foreground">Sin actividad registrada.</p>
      ) : (
        <ol className="border-border/70 ml-3 flex flex-col gap-3 border-l pl-4">
          {items.map((item) => (
            <li key={item.id} className="relative">
              <span
                className="bg-border absolute top-2 -left-[21.5px] size-2 rounded-full"
                aria-hidden
              />
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {item.actor ? (
                  <span className="flex items-center gap-1.5">
                    <UserAvatar
                      name={item.actor.name}
                      image={item.actor.image}
                      className="size-6"
                    />
                    <span className="font-medium">{item.actor.name}</span>
                  </span>
                ) : (
                  <span className="text-muted-foreground font-medium">Sistema</span>
                )}
                <span>{actionLabel(item.action).toLowerCase()}</span>
                {automaticNote(item.metadata) ? (
                  <span className="text-muted-foreground">({automaticNote(item.metadata)})</span>
                ) : null}
                {item.action === "interaction.deleted" && item.metadata ? (
                  // Which one: it no longer shows in the lead's interactions.
                  <span className="text-muted-foreground">
                    ({String(item.metadata.typeLabel ?? "Interacción")}
                    {item.metadata.outcomeLabel
                      ? ` · ${String(item.metadata.outcomeLabel)}`
                      : ""}{" "}
                    del {formatDateTime(String(item.metadata.occurredAt ?? ""))})
                    {item.metadata.notes ? ` «${String(item.metadata.notes)}»` : ""}
                  </span>
                ) : null}
                <time
                  dateTime={item.createdAt.toISOString()}
                  title={formatDateTime(item.createdAt)}
                  className="text-muted-foreground text-sm"
                >
                  {formatRelative(item.createdAt)}
                </time>
              </div>
              {item.changes ? (
                <div className="mt-1">
                  <ActivityChangesSummary changes={item.changes} />
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
