import { format } from "date-fns";
import { UserX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden } from "next/navigation";
import { Suspense } from "react";

import { AppHeader } from "@/components/layout/app-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { CreationBlockedBanner } from "@/features/prospect-exceptions/components/new-prospect-button";
import { getCreationBlock } from "@/features/prospect-exceptions/queries/get-creation-block";
import { countUnassignedProspects } from "@/features/prospects/queries/count-unassigned-prospects";
import { UNASSIGNED } from "@/features/prospects/schemas/prospect-filters-schema";
import { getSellerOptions } from "@/features/users/queries/get-assignable-users";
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
  const [branchOptions, userOptions, unassigned, blocked] = await Promise.all([
    showBranch ? getBranchOptions(ctx) : Promise.resolve([]),
    showUser ? getSellerOptions(ctx) : Promise.resolve([]),
    // Old leads without a seller: nobody gets them in their agenda until a manager assigns them.
    can(ctx, "prospects:assign") ? countUnassignedProspects(ctx) : Promise.resolve(0),
    getCreationBlock(ctx),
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
      <AppHeader
        title={`¡Bienvenido de regreso, ${firstName}!`}
        description={
          isOwnScope
            ? `Tus prospectos y seguimientos · ${label}`
            : `${ctx.tenant.name}${ctx.branchName ? ` · ${ctx.branchName}` : ""} · ${label}`
        }
      />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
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

        {blocked ? <CreationBlockedBanner blocked={blocked} /> : null}

        {unassigned > 0 ? (
          <Alert>
            <UserX aria-hidden />
            <AlertDescription className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <span>
                {unassigned === 1
                  ? "1 prospecto no tiene vendedor: no aparece en la agenda de nadie."
                  : `${unassigned} prospectos no tienen vendedor: no aparecen en la agenda de nadie.`}
              </span>
              <Link
                href={`/prospects?assignedUserId=${UNASSIGNED}`}
                className="font-medium underline-offset-4 hover:underline"
              >
                Ver y asignar
              </Link>
            </AlertDescription>
          </Alert>
        ) : null}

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
