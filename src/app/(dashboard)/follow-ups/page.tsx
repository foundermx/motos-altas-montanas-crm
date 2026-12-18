import type { Metadata } from "next";
import { forbidden } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PageHeader } from "@/components/shared/page-header";
import { getCatalogOptions } from "@/features/catalogs/queries/get-catalog-options";
import { AgendaFilters } from "@/features/follow-ups/components/agenda-filters";
import { InteractionTypesProvider } from "@/features/follow-ups/components/interaction-types-context";
import {
  AgendaBoard,
  AgendaList,
  AgendaSummary,
  AgendaWeek,
} from "@/features/follow-ups/components/agenda-views";
import type { FollowUpItemData } from "@/features/follow-ups/components/follow-up-item";
import { overdueCutoff } from "@/features/follow-ups/queries/count-overdue-follow-ups";
import {
  AGENDA_MAX_ITEMS,
  listAgenda,
  type AgendaItem,
} from "@/features/follow-ups/queries/list-agenda";
import {
  bucketFollowUps,
  groupByWeekDay,
  isOverdue,
  weekStartOf,
} from "@/features/follow-ups/services/bucket-follow-ups";
import {
  isOverdueLocked,
  overdueReschedulesLeft,
  tenantFollowUpRescheduleDays,
} from "@/features/follow-ups/services/follow-up-limits";
import { resolveAgendaFilters } from "@/features/follow-ups/services/resolve-agenda-filters";
import { can } from "@/lib/permissions/can";
import { getDataScope } from "@/lib/permissions/scope";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";
import { calendarDayInZone, tenantTimeZone } from "@/lib/utils/time-zone";

export const metadata: Metadata = { title: "Seguimientos" };

export default async function FollowUpsPage(props: PageProps<"/follow-ups">) {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "follow_ups:manage")) forbidden();

  const sp = await props.searchParams;
  const now = new Date();
  const tz = tenantTimeZone(ctx);
  const filters = resolveAgendaFilters(sp, ctx, now);
  const weekStart = weekStartOf(filters.date ? calendarDayInZone(filters.date, tz) : now, tz);

  const [result, interactionTypes] = await Promise.all([
    listAgenda(ctx, filters, now),
    getCatalogOptions(ctx, "interaction_type"),
  ]);
  const isSeller = getDataScope(ctx).kind === "own";

  const cutoff = overdueCutoff(ctx, now);
  const rescheduleMaxDays = tenantFollowUpRescheduleDays(ctx.tenant.settings);
  const toItem = (r: AgendaItem): FollowUpItemData => ({
    id: r.id,
    title: r.title,
    status: r.status,
    dueAt: r.dueAt,
    completedAt: r.completedAt,
    notes: r.notes,
    typeId: null,
    typeLabel: r.typeLabel,
    assignedUserId: r.assignedUserId,
    assignedUserName: r.assignedUserName,
    assignedUserImage: r.assignedUserImage,
    isOverdue: r.status === "pending" && isOverdue(r.dueAt, now),
    canManage: true,
    overdueLocked: isOverdueLocked(ctx, r, cutoff),
    rescheduleMaxDays,
    overdueReschedulesLeft: overdueReschedulesLeft(r.overdueRescheduleCount),
    prospect: { id: r.prospectId, name: r.prospectName, phone: r.prospectPhone },
  });
  const items = result.items.map(toItem);

  return (
    <>
      <AppHeader title="Seguimientos" />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <PageHeader
          description={isSeller ? "¿Qué tengo que hacer hoy?" : "Agenda comercial del equipo."}
        />
        <AgendaSummary counts={result.summary} />
        <AgendaFilters
          view={filters.view}
          status={result.effective.status}
          assignedUserId={result.effective.assignedUserId}
          users={result.userOptions.map((u) => ({ value: u.id, label: u.name }))}
          weekStart={weekStart}
          canExport={can(ctx, "follow_ups:export")}
        />
        {result.truncated ? (
          <Alert>
            <AlertDescription>
              Se muestran los primeros {AGENDA_MAX_ITEMS} seguimientos, los más antiguos primero.
              Hay más: filtra por vendedor o completa estos para ver el resto.
            </AlertDescription>
          </Alert>
        ) : null}
        <InteractionTypesProvider
          types={interactionTypes.map((t) => ({ value: t.id, label: t.label }))}
        >
          {filters.view === "week" ? (
            <AgendaWeek days={groupByWeekDay(items, weekStart, tz)} />
          ) : filters.view === "board" ? (
            <AgendaBoard buckets={bucketFollowUps(items, now, tz)} />
          ) : (
            <AgendaList
              buckets={bucketFollowUps(items, now, tz)}
              showBuckets={result.effective.status === "pending"}
            />
          )}
        </InteractionTypesProvider>
      </div>
    </>
  );
}
