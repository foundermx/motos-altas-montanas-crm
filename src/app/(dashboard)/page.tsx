import { format } from "date-fns";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden } from "next/navigation";
import { Suspense } from "react";

import { AppHeader } from "@/components/layout/app-header";
import { Skeleton } from "@/components/ui/skeleton";
import { getBranchOptions } from "@/features/branches/queries/get-branches";
import { DashboardChartsSection } from "@/features/dashboard/components/dashboard-charts-section";
import { DashboardFilterBar } from "@/features/dashboard/components/dashboard-filter-bar";
import { DashboardMetricsSection } from "@/features/dashboard/components/dashboard-metrics-section";
import {
  ChartsSkeleton,
  MetricCardsSkeleton,
} from "@/features/dashboard/components/dashboard-skeletons";
import { MyDaySection } from "@/features/dashboard/components/my-day";
import { TeamToday } from "@/features/dashboard/components/team-today";
import { periodLabel } from "@/features/dashboard/lib/period-label";
import {
  dashboardFiltersKey,
  parseDashboardFilters,
  resolveDashboardFilters,
} from "@/features/dashboard/schemas/dashboard-filters-schema";
import { CreationBlockedBanner } from "@/features/prospect-exceptions/components/new-prospect-button";
import { getCreationBlock } from "@/features/prospect-exceptions/queries/get-creation-block";
import { getSellerOptions } from "@/features/users/queries/get-assignable-users";
import { can } from "@/lib/permissions/can";
import { getDataScope } from "@/lib/permissions/scope";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";
import type { TenantContext } from "@/lib/tenant/types";
import { cn } from "@/lib/utils";
import { formatWeekday } from "@/lib/utils/format";
import { getParam, type SearchParams } from "@/lib/utils/search-params";

export const metadata: Metadata = { title: "Hoy" };

const NUMBERS_TAB = "numeros";

/** Home by scope: a seller gets "Mi día" (and "Mis números" apart), managers "Mi equipo hoy". */
export default async function HomePage(props: PageProps<"/">) {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "dashboard:view")) forbidden();
  const sp = await props.searchParams;
  const isSeller = getDataScope(ctx).kind === "own";
  const numbers = isSeller && getParam(sp, "tab") === NUMBERS_TAB;

  return (
    <>
      <AppHeader
        title={isSeller ? "Mi día" : "Mi equipo hoy"}
        description={[formatWeekday(new Date()), ctx.branchName ?? ctx.tenant.name].join(" · ")}
      />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        {isSeller ? <SellerTabs numbers={numbers} /> : null}
        {isSeller && !numbers ? (
          <>
            <Suspense fallback={null}>
              <CreationBlock ctx={ctx} />
            </Suspense>
            <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
              <MyDaySection ctx={ctx} />
            </Suspense>
          </>
        ) : (
          <PeriodDashboard ctx={ctx} searchParams={sp} />
        )}
      </div>
    </>
  );
}

async function CreationBlock({ ctx }: { ctx: TenantContext }) {
  const blocked = await getCreationBlock(ctx);
  return blocked ? <CreationBlockedBanner blocked={blocked} /> : null;
}

function SellerTabs({ numbers }: { numbers: boolean }) {
  const tabs = [
    { href: "/", label: "Hoy", active: !numbers },
    { href: `/?tab=${NUMBERS_TAB}`, label: "Mis números", active: numbers },
  ];
  return (
    <nav aria-label="Vista" className="bg-foreground/4 rounded-rail flex w-fit gap-1 p-1.5">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.active ? "page" : undefined}
          className={cn(
            "flex h-10 items-center rounded-full px-5",
            t.active ? "bg-card dark:bg-foreground/15 font-medium shadow-sm" : "hover:bg-card/70",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

/** Numbers of a period: the seller's own tab, and the manager's page under the team's day. */
async function PeriodDashboard({
  ctx,
  searchParams,
}: {
  ctx: TenantContext;
  searchParams: SearchParams;
}) {
  const scope = getDataScope(ctx);
  const isOwnScope = scope.kind === "own";
  const showBranch = scope.kind === "tenant";

  // Filter options respect the actor's scope (and double as the allow-list for the user filter).
  const [branchOptions, sellers] = await Promise.all([
    showBranch ? getBranchOptions(ctx) : Promise.resolve([]),
    isOwnScope ? Promise.resolve([]) : getSellerOptions(ctx),
  ]);
  const filters = resolveDashboardFilters(
    ctx,
    parseDashboardFilters(searchParams),
    sellers.map((u) => u.id),
  );
  const label = periodLabel(filters.period, filters.range);
  const key = dashboardFiltersKey(filters);
  const filterBar = (
    <DashboardFilterBar
      period={filters.period}
      from={filters.period === "custom" ? format(filters.range.from, "yyyy-MM-dd") : ""}
      to={filters.period === "custom" ? format(filters.range.to, "yyyy-MM-dd") : ""}
      branchId={filters.branchId}
      assignedUserId={filters.assignedUserId}
      branchOptions={branchOptions}
      userOptions={sellers.map((u) => ({ id: u.id, name: u.name }))}
      showBranch={showBranch}
      showUser={!isOwnScope}
    />
  );

  return (
    <>
      {isOwnScope ? (
        filterBar
      ) : (
        <TeamToday
          ctx={ctx}
          filters={filters}
          sellers={sellers}
          periodLabel={label}
          filterBar={filterBar}
          suspenseKey={key}
        />
      )}
      <Suspense key={`metrics-${key}`} fallback={<MetricCardsSkeleton />}>
        <DashboardMetricsSection ctx={ctx} filters={filters} periodLabel={label} />
      </Suspense>
      <Suspense key={`charts-${key}`} fallback={<ChartsSkeleton count={4} />}>
        <DashboardChartsSection
          ctx={ctx}
          filters={filters}
          periodLabel={label}
          isOwnScope={isOwnScope}
        />
      </Suspense>
    </>
  );
}
