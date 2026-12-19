import { History } from "lucide-react";
import type { Metadata } from "next";
import { forbidden } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { PaginationControls } from "@/components/shared/pagination-controls";
import { toActivityRow } from "@/features/audit-log/activity-row";
import { ACTIVITY_ENTITY_TYPES, BRANCH_ENTITY_TYPES } from "@/features/audit-log/action-labels";
import { ActivityFilters } from "@/features/audit-log/components/activity-filters";
import { ActivityTable } from "@/features/audit-log/components/activity-table";
import { listActivity } from "@/features/audit-log/queries/list-activity";
import { parseActivityFilters } from "@/features/audit-log/schemas/activity-filters-schema";
import { getUserOptions } from "@/features/users/queries/get-assignable-users";
import { tenantActivityRetentionMonths } from "@/lib/audit/retention";
import { can } from "@/lib/permissions/can";
import { getDataScope } from "@/lib/permissions/scope";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";

export const metadata: Metadata = { title: "Actividad" };

export default async function ActivityPage(props: PageProps<"/activity">) {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "activity_log:view")) forbidden();

  const filters = parseActivityFilters(await props.searchParams);
  const [result, actors] = await Promise.all([listActivity(ctx, filters), getUserOptions(ctx)]);
  const hasFilters = Boolean(
    filters.entityType ||
    filters.action ||
    filters.actorUserId ||
    filters.from ||
    filters.to ||
    filters.q,
  );

  return (
    <>
      <AppHeader title="Actividad" />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <PageHeader
          description={`Quién hizo qué, sobre qué registro y cuándo. Interacciones y seguimientos se conservan ${tenantActivityRetentionMonths(ctx.tenant.settings)} meses; el resto del historial, siempre.`}
        />
        <div className="flex flex-col gap-4">
          <ActivityFilters
            actors={actors.map((u) => ({ id: u.id, name: u.name }))}
            canExport={can(ctx, "activity_log:export")}
            entityTypes={
              getDataScope(ctx).kind === "tenant" ? ACTIVITY_ENTITY_TYPES : BRANCH_ENTITY_TYPES
            }
          />
          {result.items.length === 0 ? (
            <EmptyState
              icon={History}
              title={hasFilters ? "Sin resultados" : "Sin actividad"}
              description={
                hasFilters
                  ? "Ningún registro coincide con los filtros. Ajusta o limpia los filtros."
                  : "Aquí aparecerán los cambios conforme el equipo trabaje en el CRM."
              }
            />
          ) : (
            <>
              <ActivityTable items={result.items.map(toActivityRow)} />
              <PaginationControls
                page={result.page}
                pageSize={result.pageSize}
                total={result.total}
                itemLabel={["actividad", "actividades"]}
              />
            </>
          )}
        </div>
      </div>
    </>
  );
}
