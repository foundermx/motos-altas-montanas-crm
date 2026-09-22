import { format } from "date-fns";
import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { Suspense } from "react";

import { AppHeader } from "@/components/layout/app-header";
import { PageHeader } from "@/components/shared/page-header";
import { getBranchOptions } from "@/features/branches/queries/get-branches";
import { DashboardChartsSection } from "@/features/dashboard/components/dashboard-charts-section";
import { DashboardFilterBar } from "@/features/dashboard/components/dashboard-filter-bar";
import { DashboardMetricsSection } from "@/features/dashboard/components/dashboard-metrics-section";
import {
  ChartsSkeleton,
  MetricCardsSkeleton,
} from "@/features/dashboard/components/dashboard-skeletons";
import { periodLabel } from "@/features/dashboard/lib/period-label";
import {
  dashboardFiltersKey,
  parseDashboardFilters,
  resolveDashboardFilters,
} from "@/features/dashboard/schemas/dashboard-filters-schema";
import { getUserOptions } from "@/features/users/queries/get-assignable-users";
import { can } from "@/lib/permissions/can";
import { getDataScope } from "@/lib/permissions/scope";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage(props: PageProps<"/">) {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "dashboard:view")) forbidden();

  const scope = getDataScope(ctx);
  const isOwnScope = scope.kind === "own";
  const showBranch = scope.kind === "tenant";
  const showUser = !isOwnScope;

  const sp = await props.searchParams;
  const input = parseDashboardFilters(sp);

  // Filter options respect the actor's scope (and double as the allow-list for the user filter).
  const [branchOptions, userOptions] = await Promise.all([
    showBranch ? getBranchOptions(ctx) : Promise.resolve([]),
    showUser ? getUserOptions(ctx) : Promise.resolve([]),
  ]);
  const filters = resolveDashboardFilters(
    ctx,
    input,
    userOptions.map((u) => u.id),
  );
  const label = periodLabel(filters.period, filters.range);
  // Greeting uses the first word of the trusted session name (never client input).
  const firstName = ctx.user.name.trim().split(/\s+/)[0] || ctx.user.name;
  const key = dashboardFiltersKey(filters);

  return (
    <>
      <AppHeader />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <PageHeader
          title={`¡Bienvenido de regreso, ${firstName}!`}
          description={
            isOwnScope
              ? `Tus prospectos y seguimientos · ${label}`
              : `${ctx.tenant.name}${ctx.branchName ? ` · ${ctx.branchName}` : ""} · ${label}`
          }
        />
        <DashboardFilterBar
          period={filters.period}
          from={filters.period === "custom" ? format(filters.range.from, "yyyy-MM-dd") : ""}
          to={filters.period === "custom" ? format(filters.range.to, "yyyy-MM-dd") : ""}
          branchId={filters.branchId}
          assignedUserId={filters.assignedUserId}
          branchOptions={branchOptions}
          userOptions={userOptions.map((u) => ({ id: u.id, name: u.name }))}
          showBranch={showBranch}
          showUser={showUser}
        />

        <Suspense key={`metrics-${key}`} fallback={<MetricCardsSkeleton />}>
          <DashboardMetricsSection ctx={ctx} filters={filters} periodLabel={label} />
        </Suspense>

        <Suspense key={`charts-${key}`} fallback={<ChartsSkeleton count={isOwnScope ? 4 : 6} />}>
          <DashboardChartsSection
            ctx={ctx}
            filters={filters}
            periodLabel={label}
            isOwnScope={isOwnScope}
            showBranch={showBranch}
          />
        </Suspense>
      </div>
    </>
  );
}
