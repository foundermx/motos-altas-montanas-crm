import type { Metadata } from "next";
import { forbidden } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PageHeader } from "@/components/shared/page-header";
import { AgendaFilters } from "@/features/follow-ups/components/agenda-filters";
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
import { canDeleteFollowUp } from "@/features/follow-ups/services/can-delete-follow-up";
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

  const result = await listAgenda(ctx, filters);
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
    canDelete: canDeleteFollowUp(ctx, r),
    overdueLocked: isOverdueLocked(ctx, r, cutoff),
    rescheduleMaxDays,
    overdueReschedulesLeft: overdueReschedulesLeft(r.overdueRescheduleCount),
    prospect: { id: r.prospectId, name: r.prospectName, phone: r.prospectPhone },
  });
  const items = result.items.map(toItem);

  return (
    <>
      <AppHeader />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <PageHeader
          title="Seguimientos"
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
      </div>
    </>
  );
}
