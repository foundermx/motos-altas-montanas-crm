import { addDays } from "date-fns";
import type { Metadata } from "next";
import { forbidden } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { PageHeader } from "@/components/shared/page-header";
import { AgendaFilters } from "@/features/follow-ups/components/agenda-filters";
import {
  AgendaList,
  AgendaSummary,
  AgendaWeek,
} from "@/features/follow-ups/components/agenda-views";
import type { FollowUpItemData } from "@/features/follow-ups/components/follow-up-item";
import { listAgenda, type AgendaItem } from "@/features/follow-ups/queries/list-agenda";
import { agendaFiltersSchema } from "@/features/follow-ups/schemas/follow-up-schema";
import {
  bucketFollowUps,
  groupByWeekDay,
  isOverdue,
  weekStartOf,
} from "@/features/follow-ups/services/bucket-follow-ups";
import { canDeleteFollowUp } from "@/features/follow-ups/services/can-delete-follow-up";
import { can } from "@/lib/permissions/can";
import { getDataScope } from "@/lib/permissions/scope";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";
import { getParam } from "@/lib/utils/search-params";
import { calendarDayInZone, tenantTimeZone } from "@/lib/utils/time-zone";

export const metadata: Metadata = { title: "Seguimientos" };

export default async function FollowUpsPage(props: PageProps<"/follow-ups">) {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "follow_ups:manage")) forbidden();

  const sp = await props.searchParams;
  const parsed = agendaFiltersSchema.safeParse({
    assignedUserId: getParam(sp, "assignedUserId"),
    status: getParam(sp, "status"),
    view: getParam(sp, "view"),
    date: getParam(sp, "date"),
  });
  const base = parsed.success ? parsed.data : agendaFiltersSchema.parse({});

  const now = new Date();
  const tz = tenantTimeZone(ctx);
  const weekStart = weekStartOf(base.date ? calendarDayInZone(base.date, tz) : now, tz);
  const filters =
    base.view === "week" ? { ...base, from: weekStart, to: addDays(weekStart, 7) } : base;

  const result = await listAgenda(ctx, filters);
  const isSeller = getDataScope(ctx).kind === "own";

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
        />
        {filters.view === "week" ? (
          <AgendaWeek days={groupByWeekDay(items, weekStart, tz)} />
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
