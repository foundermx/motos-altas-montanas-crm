import type { TenantContext } from "@/lib/tenant/types";

import { getDashboardCharts } from "../queries/get-charts";
import { getTodayFollowUps } from "../queries/get-today-follow-ups";
import type { DashboardFilters } from "../schemas/dashboard-filters-schema";
import { BranchComparisonChart } from "./charts/branch-comparison-chart";
import { FunnelChart } from "./charts/funnel-chart";
import { ProspectsByPeriodChart } from "./charts/prospects-by-period-chart";
import { SalesByPeriodChart } from "./charts/sales-by-period-chart";
import { SellerBarChart } from "./charts/seller-bar-chart";
import { StageDistributionChart } from "./charts/stage-distribution-chart";
import { ChartCard } from "./chart-card";
import { TodayFollowUps } from "./today-follow-ups";

type Props = {
  ctx: TenantContext;
  filters: DashboardFilters;
  periodLabel: string;
  /** Sellers ("own" scope): charts 1–3 + today's agenda. Managers: + seller/sales series. */
  isOwnScope: boolean;
};

/** Async RSC streamed inside its own Suspense boundary. Charts are client components fed plain data. */
export async function DashboardChartsSection({ ctx, filters, periodLabel, isOwnScope }: Props) {
  const [charts, today] = await Promise.all([
    getDashboardCharts(ctx, filters, { includeSellerSeries: !isOwnScope }),
    // Everyone gets their own "Hoy" list (managers also carry follow-ups).
    getTodayFollowUps(ctx, 5),
  ]);

  const bucketLabel = charts.bucket === "day" ? "por día" : "por semana";
  const hasFunnel = charts.funnel.some((s) => s.count > 0) || charts.lost > 0;

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2" data-testid="dashboard-charts">
      <TodayFollowUps items={today} />

      <ChartCard
        title="Prospectos nuevos"
        description={`${periodLabel} · ${bucketLabel}`}
        empty={charts.prospectsByPeriod.every((p) => p.count === 0)}
      >
        <ProspectsByPeriodChart data={charts.prospectsByPeriod} bucket={charts.bucket} />
      </ChartCard>

      <ChartCard
        title="Distribución por etapa"
        description="Etapa actual de los prospectos en tu alcance"
        empty={charts.distributionByStage.length === 0}
        emptyLabel="Sin prospectos"
      >
        <StageDistributionChart data={charts.distributionByStage} />
      </ChartCard>

      <ChartCard
        title="Embudo"
        description="Prospectos por categoría de etapa (actual)"
        empty={!hasFunnel}
        emptyLabel="Sin prospectos"
      >
        <FunnelChart funnel={charts.funnel} lost={charts.lost} />
      </ChartCard>

      {!isOwnScope ? (
        <>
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
        </>
      ) : null}

      {charts.branchComparison ? (
        <ChartCard
          title="Comparativa de sucursales"
          description={`Todas las sucursales · ${periodLabel}`}
          empty={charts.branchComparison.length === 0}
          emptyLabel="Sin sucursales activas"
          className="xl:col-span-2"
        >
          <div data-testid="branch-comparison">
            <BranchComparisonChart data={charts.branchComparison} />
          </div>
        </ChartCard>
      ) : null}
    </div>
  );
}
