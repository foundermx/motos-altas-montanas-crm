import { addDays, format } from "date-fns";
import type { Metadata } from "next";
import { forbidden } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AgendaFilters } from "@/features/follow-ups/components/agenda-filters";
import {
  AgendaBoard,
  AgendaByOwner,
  AgendaFlatList,
  AgendaList,
  AgendaWeek,
} from "@/features/follow-ups/components/agenda-views";
import { AGENDA_MAX_ITEMS, listAgenda } from "@/features/follow-ups/queries/list-agenda";
import { agendaItemData } from "@/features/follow-ups/services/agenda-item-data";
import {
  bucketFollowUps,
  groupByWeekDay,
  weekStartOf,
} from "@/features/follow-ups/services/bucket-follow-ups";
import { resolveAgendaFilters } from "@/features/follow-ups/services/resolve-agenda-filters";
import { ContactCatalogProvider } from "@/features/interactions/components/contact-catalog-context";
import { getContactCatalog } from "@/features/interactions/queries/get-contact-catalog";
import { can } from "@/lib/permissions/can";
import { getDataScope } from "@/lib/permissions/scope";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";
import { formatDayRange } from "@/lib/utils/format";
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

  const [result, catalog] = await Promise.all([
    listAgenda(ctx, filters, now),
    getContactCatalog(ctx),
  ]);
  const isSeller = getDataScope(ctx).kind === "own";

  const items = result.items.map((r) => agendaItemData(ctx, r, now));

  const isClosedView = ["completed", "cancelled", "all"].includes(result.effective.status);

  return (
    <>
      <AppHeader title="Seguimientos" />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <AgendaFilters
          view={filters.view}
          status={result.effective.status}
          assignedUserId={result.effective.assignedUserId}
          users={result.userOptions.map((u) => ({ value: u.id, label: u.name }))}
          counts={result.summary}
          week={{
            label: formatDayRange(weekStart, addDays(weekStart, 6)),
            previous: format(addDays(weekStart, -7), "yyyy-MM-dd"),
            next: format(addDays(weekStart, 7), "yyyy-MM-dd"),
          }}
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
        <ContactCatalogProvider catalog={catalog}>
          {filters.view === "week" ? (
            <AgendaWeek days={groupByWeekDay(items, weekStart, tz)} />
          ) : filters.view === "board" ? (
            <AgendaBoard buckets={bucketFollowUps(items, now, tz)} />
          ) : isClosedView ? (
            <AgendaFlatList items={items} showAssignee={!isSeller} />
          ) : isSeller ? (
            <AgendaList buckets={bucketFollowUps(items, now, tz)} />
          ) : (
            <AgendaByOwner items={items} />
          )}
        </ContactCatalogProvider>
      </div>
    </>
  );
}
