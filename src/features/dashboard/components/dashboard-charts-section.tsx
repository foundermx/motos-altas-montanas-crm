import { resolveTemperatureLabels } from "@/features/prospects/prospect-labels";
import type { TenantContext } from "@/lib/tenant/types";

import { conversionCaption } from "../lib/metrics";
import { getDashboardCharts } from "../queries/get-charts";
import { getDeletedByMonth, getTemperatureDistribution } from "../queries/get-lead-health";
import { getDashboardMetrics } from "../queries/get-metrics";
import { getProspectsBySource } from "../queries/get-sources";
import { getRecentCancellations, getTemperatureTransitions } from "../queries/get-team-performance";
import type { DashboardFilters } from "../schemas/dashboard-filters-schema";
import { ChartCard } from "./chart-card";
import { BranchComparisonChart } from "./charts/branch-comparison-chart";
import { DeletedByMonthChart } from "./charts/deleted-by-month-chart";
import { BUCKET_LABELS } from "./charts/format-bucket";
import { FunnelChart } from "./charts/funnel-chart";
import { PeriodBarChart } from "./charts/period-bar-chart";
import { RankingBarChart } from "./charts/ranking-bar-chart";
import { ConversionGauge } from "./conversion-gauge";
import { PipelineStrip } from "./pipeline-strip";
import { CancellationsList, TemperatureTransitionsList } from "./team-performance";
import { TemperatureBars } from "./temperature-bars";

type Props = {
  ctx: TenantContext;
  filters: DashboardFilters;
  periodLabel: string;
  /** Sellers ("own" scope) see their own series; managers add the ones per seller. */
  isOwnScope: boolean;
};

/**
 * Async RSC streamed inside its own Suspense boundary. Charts are client components fed plain
 * data. Cards without data are not rendered, so the grid closes up around the ones that have it.
 */
export async function DashboardChartsSection({ ctx, filters, periodLabel, isOwnScope }: Props) {
  const [metrics, charts, sources, deleted, temperatures, transitions, cancellations] =
    await Promise.all([
      getDashboardMetrics(ctx, filters), // cached: same call as the KPI tiles
      getDashboardCharts(ctx, filters, { includeSellerSeries: !isOwnScope }),
      getProspectsBySource(ctx, filters),
      isOwnScope ? Promise.resolve([]) : getDeletedByMonth(ctx, filters),
      getTemperatureDistribution(ctx, filters),
      getTemperatureTransitions(ctx, filters),
      getRecentCancellations(ctx, filters),
    ]);
  const temperatureLabels = resolveTemperatureLabels(ctx.tenant.settings.temperatureLabels);
  const bucketLabel = BUCKET_LABELS[charts.bucket];
  // A sale always has its seller; old ones without it would only add a "Sin asignar" bar.
  const salesBySeller = charts.salesBySeller.filter((s) => s.userId !== null);

  return (
    <div className="flex flex-col gap-4" data-testid="dashboard-charts">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ConversionGauge
          value={metrics.conversionRate}
          caption={conversionCaption(metrics.convertedOfNew, metrics.newInPeriod)}
        />
        <ChartCard
          title="¿Cómo llegaron?"
          description={`Prospectos creados · ${periodLabel}`}
          empty={sources.length === 0}
        >
          <RankingBarChart
            data={sources.map((s) => ({ name: s.label, count: s.count }))}
            label="Prospectos"
          />
        </ChartCard>
      </div>

      {charts.distributionByStage.length > 0 ? (
        <PipelineStrip stages={charts.distributionByStage} />
      ) : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartCard
          title="Prospectos nuevos"
          description={`${periodLabel} · ${bucketLabel}`}
          empty={charts.prospectsByPeriod.every((p) => p.count === 0)}
        >
          <PeriodBarChart
            data={charts.prospectsByPeriod}
            bucket={charts.bucket}
            label="Prospectos nuevos"
          />
        </ChartCard>
        <ChartCard
          title="Ventas"
          description={`${periodLabel} · ${bucketLabel}`}
          empty={charts.salesByPeriod.every((p) => p.count === 0)}
        >
          <PeriodBarChart data={charts.salesByPeriod} bucket={charts.bucket} label="Ventas" />
        </ChartCard>
        <ChartCard
          title="Prospectos por vendedor"
          description={`Creados · ${periodLabel}`}
          empty={charts.prospectsBySeller.length === 0}
        >
          <RankingBarChart data={charts.prospectsBySeller} label="Prospectos" />
        </ChartCard>
        <ChartCard
          title="Ventas por vendedor"
          description={periodLabel}
          empty={salesBySeller.length === 0}
        >
          <RankingBarChart data={salesBySeller} label="Ventas" />
        </ChartCard>
        <ChartCard
          title="Embudo"
          description="Prospectos por categoría de etapa (actual)"
          empty={charts.funnel.every((s) => s.count === 0) && charts.lost === 0}
        >
          <FunnelChart funnel={charts.funnel} lost={charts.lost} />
        </ChartCard>
        <ChartCard
          title="Temperatura de prospectos"
          description="Prospectos activos (actual)"
          empty={temperatures.every((t) => t.count === 0)}
        >
          <TemperatureBars data={temperatures} labels={temperatureLabels} />
        </ChartCard>
        <ChartCard
          title="Cambios de temperatura"
          description={periodLabel}
          empty={transitions.length === 0}
        >
          <TemperatureTransitionsList data={transitions} labels={temperatureLabels} />
        </ChartCard>
        <ChartCard
          title="Prospectos cancelados"
          description={`Con su motivo · ${periodLabel}`}
          empty={cancellations.length === 0}
        >
          <CancellationsList items={cancellations} />
        </ChartCard>
        <ChartCard
          title="Prospectos eliminados por mes"
          description="Últimos 12 meses · manual vs. por inactividad"
          empty={deleted.every((d) => d.manual + d.inactivity === 0)}
        >
          <DeletedByMonthChart data={deleted} />
        </ChartCard>
        <ChartCard
          title="Comparativa de sucursales"
          description={`Todas las sucursales · ${periodLabel}`}
          empty={!charts.branchComparison || charts.branchComparison.length === 0}
          className="xl:col-span-2"
        >
          <div data-testid="branch-comparison">
            <BranchComparisonChart data={charts.branchComparison ?? []} />
          </div>
        </ChartCard>
      </div>
    </div>
  );
}
