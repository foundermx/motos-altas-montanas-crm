import { Percent, Sparkles, Trophy, Users } from "lucide-react";

import { StatCard } from "@/components/shared/stat-card";
import { formatPercent } from "@/lib/utils/format";

import { CONVERSION_FORMULA } from "../lib/metrics";
import type { DashboardMetrics } from "../queries/get-metrics";

/** Shared with the skeleton so streaming causes no layout shift. */
export const METRICS_GRID = "grid grid-cols-2 gap-4 lg:grid-cols-4";

/** The four numbers of the period. What needs action today is not here: see `MyDaySection`. */
export function MetricCards({
  metrics,
  periodLabel,
}: {
  metrics: DashboardMetrics;
  periodLabel: string;
}) {
  return (
    <div className={METRICS_GRID} data-testid="metric-cards">
      <StatCard label="Activos" value={metrics.open} hint="Abiertos hoy" icon={<Users />} />
      <StatCard label="Nuevos" value={metrics.newInPeriod} hint={periodLabel} icon={<Sparkles />} />
      <StatCard label="Ventas" value={metrics.converted} hint={periodLabel} icon={<Trophy />} />
      <div title={CONVERSION_FORMULA} className="grid">
        <StatCard
          label="Conversión"
          value={formatPercent(metrics.conversionRate, 0)}
          hint={`${metrics.convertedOfNew} de ${metrics.newInPeriod} nuevos`}
          icon={<Percent />}
        />
      </div>
    </div>
  );
}
