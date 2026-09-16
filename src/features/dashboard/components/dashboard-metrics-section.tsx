import type { TenantContext } from "@/lib/tenant/types";

import { getDashboardMetrics } from "../queries/get-metrics";
import type { DashboardFilters } from "../schemas/dashboard-filters-schema";
import { MetricCards } from "./metric-cards";

/** Async RSC streamed inside its own Suspense boundary. */
export async function DashboardMetricsSection({
  ctx,
  filters,
  periodLabel,
}: {
  ctx: TenantContext;
  filters: DashboardFilters;
  periodLabel: string;
}) {
  const metrics = await getDashboardMetrics(ctx, filters);
  return <MetricCards metrics={metrics} periodLabel={periodLabel} />;
}
