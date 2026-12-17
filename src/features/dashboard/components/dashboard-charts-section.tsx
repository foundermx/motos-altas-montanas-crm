import { resolveTemperatureLabels } from "@/features/prospects/prospect-labels";
import type { TenantContext } from "@/lib/tenant/types";

import { getDashboardCharts } from "../queries/get-charts";
import { getDeletedByMonth, getTemperatureDistribution } from "../queries/get-lead-health";
import { getDashboardMetrics } from "../queries/get-metrics";
import {
  getRecentCancellations,
  getSellerPerformance,
  getTemperatureTransitions,
} from "../queries/get-team-performance";
import { getRecentProspects } from "../queries/get-recent-prospects";
import { getProspectsBySource } from "../queries/get-sources";
import { getTodayFollowUps } from "../queries/get-today-follow-ups";
import type { DashboardFilters } from "../schemas/dashboard-filters-schema";
import { BranchComparisonChart } from "./charts/branch-comparison-chart";
import { DeletedByMonthChart } from "./charts/deleted-by-month-chart";
import { BUCKET_LABELS } from "./charts/format-bucket";
import { FunnelChart } from "./charts/funnel-chart";
import { ProspectsByPeriodChart } from "./charts/prospects-by-period-chart";
import { SalesByPeriodChart } from "./charts/sales-by-period-chart";
import { SellerBarChart } from "./charts/seller-bar-chart";
import { SourceTimelineChart } from "./charts/source-timeline-chart";
import { ChartCard } from "./chart-card";
import { conversionCaption } from "../lib/metrics";
import { ConversionGauge } from "./conversion-gauge";
import { PipelineStrip } from "./pipeline-strip";
import { RecentProspects } from "./recent-prospects";
import {
  CancellationsList,
  SellerPerformanceTable,
  TemperatureTransitionsList,
} from "./team-performance";
import { TemperatureBars } from "./temperature-bars";
import { TodayFollowUps } from "./today-follow-ups";

type Props = {
  ctx: TenantContext;
  filters: DashboardFilters;
  periodLabel: string;
  /** Sellers ("own" scope): pipeline, trend, sources + their agenda. Managers: + seller/sales series. */
  isOwnScope: boolean;
  /** Branch column/filters only make sense when the actor spans more than one branch. */
  showBranch: boolean;
};

/**
 * Async RSC streamed inside its own Suspense boundary. Charts are client components fed plain
 * data. Layout mirrors how the screen is read: conversion and source mix first, then the day's
 * work and the newest prospects, then the pipeline and the detail charts.
 */
export async function DashboardChartsSection({
  ctx,
  filters,
  periodLabel,
  isOwnScope,
  showBranch,
}: Props) {
  const [
    metrics,
    charts,
    today,
    sources,
    recent,
    deleted,
    temperatures,
    transitions,
    performance,
    cancellations,
  ] = await Promise.all([
    getDashboardMetrics(ctx, filters),
    getDashboardCharts(ctx, filters, { includeSellerSeries: !isOwnScope }),
    // Same scope and filters as the follow-ups KPI: a manager sees the team's day.
    getTodayFollowUps(ctx, filters, 5),
    getProspectsBySource(ctx, filters),
    getRecentProspects(ctx, filters, 6),
    getDeletedByMonth(ctx, filters),
    getTemperatureDistribution(ctx, filters),
    getTemperatureTransitions(ctx, filters),
    isOwnScope ? Promise.resolve([]) : getSellerPerformance(ctx, filters),
    getRecentCancellations(ctx, filters),
  ]);
  const temperatureLabels = resolveTemperatureLabels(ctx.tenant.settings.temperatureLabels);

  const bucketLabel = BUCKET_LABELS[charts.bucket];
  const hasFunnel = charts.funnel.some((s) => s.count > 0) || charts.lost > 0;

  return (
    <div className="flex flex-col gap-4" data-testid="dashboard-charts">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ConversionGauge
          value={metrics.conversionRate}
          caption={conversionCaption(metrics.convertedOfNew, metrics.newInPeriod)}
        />

        <ChartCard
          title="Prospectos por fuente"
          description={`Creados · ${periodLabel} · ${bucketLabel}`}
          empty={sources.length === 0}
          emptyLabel="Sin prospectos en el periodo"
        >
          <SourceTimelineChart data={sources} bucket={charts.bucket} />
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <TodayFollowUps data={today} />
        <RecentProspects items={recent} showBranch={showBranch} showSeller={!isOwnScope} />
      </div>

      <PipelineStrip stages={charts.distributionByStage} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartCard
          title="Prospectos nuevos"
          description={`${periodLabel} · ${bucketLabel}`}
          empty={charts.prospectsByPeriod.every((p) => p.count === 0)}
        >
          <ProspectsByPeriodChart data={charts.prospectsByPeriod} bucket={charts.bucket} />
        </ChartCard>

        <ChartCard
          title="Embudo"
          description="Prospectos por categoría de etapa (actual)"
          empty={!hasFunnel}
          emptyLabel="Sin prospectos"
        >
          <FunnelChart funnel={charts.funnel} lost={charts.lost} />
        </ChartCard>
      </div>

      {!isOwnScope ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <ChartCard
            title="Prospectos por vendedor"
            description={`Creados · ${periodLabel}`}
            empty={charts.prospectsBySeller.length === 0}
          >
            <SellerBarChart data={charts.prospectsBySeller} label="Prospectos" />
          </ChartCard>

          <ChartCard
            title="Ventas por vendedor"
            description={`Convertidos · ${periodLabel}`}
            empty={charts.salesBySeller.length === 0}
          >
            <SellerBarChart data={charts.salesBySeller} label="Ventas" color="var(--chart-4)" />
          </ChartCard>

          <ChartCard
            title="Ventas"
            description={`Convertidos · ${periodLabel} · ${bucketLabel}`}
            empty={charts.salesByPeriod.every((p) => p.count === 0)}
          >
            <SalesByPeriodChart data={charts.salesByPeriod} bucket={charts.bucket} />
          </ChartCard>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <ChartCard
          title="Temperatura de prospectos"
          description="Prospectos activos (actual)"
          empty={temperatures.every((t) => t.count === 0)}
          emptyLabel="Sin prospectos"
        >
          <TemperatureBars data={temperatures} labels={temperatureLabels} />
        </ChartCard>
        <ChartCard
          title="Prospectos eliminados por mes"
          description="Últimos 12 meses · manual vs. por inactividad"
          empty={deleted.every((d) => d.manual + d.inactivity === 0)}
          emptyLabel="Sin prospectos eliminados"
          className="xl:col-span-2"
        >
          <DeletedByMonthChart data={deleted} />
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartCard
          title="Cambios de temperatura"
          description={`Frío/tibio/caliente · ${periodLabel}`}
          empty={transitions.length === 0}
          emptyLabel="Sin cambios de temperatura en el periodo"
        >
          <TemperatureTransitionsList data={transitions} labels={temperatureLabels} />
        </ChartCard>
        <ChartCard
          title="Prospectos cancelados"
          description={`Con su motivo · ${periodLabel}`}
          empty={cancellations.length === 0}
          emptyLabel="Sin cancelaciones en el periodo"
        >
          <CancellationsList items={cancellations} />
        </ChartCard>
      </div>

      {!isOwnScope ? <SellerPerformanceTable rows={performance} periodLabel={periodLabel} /> : null}

      {charts.branchComparison ? (
        <ChartCard
          title="Comparativa de sucursales"
          description={`Todas las sucursales · ${periodLabel}`}
          empty={charts.branchComparison.length === 0}
          emptyLabel="Sin sucursales activas"
        >
          <div data-testid="branch-comparison">
            <BranchComparisonChart data={charts.branchComparison} />
          </div>
        </ChartCard>
      ) : null}
    </div>
  );
}
