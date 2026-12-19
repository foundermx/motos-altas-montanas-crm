import { Sparkles, Trophy, UserRound, Users } from "lucide-react";

import { StatCard } from "@/components/shared/stat-card";
import type { DashboardMetrics } from "../queries/get-metrics";

/** Shared with the skeleton so streaming causes no layout shift. */
export const METRICS_GRID = "grid grid-cols-2 gap-4 lg:grid-cols-4";

/** The four numbers of the period; conversion has its own dial (`ConversionGauge`). What needs action today is not here: see `MyDaySection`. */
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
      <StatCard
        label="Nuevos"
        tone="blue"
        value={metrics.newInPeriod}
        hint={periodLabel}
        icon={<Sparkles />}
      />
      <StatCard
        label="Ventas"
        tone="green"
        value={metrics.converted}
        hint={periodLabel}
        icon={<Trophy />}
      />
      <StatCard
        label="Interesados"
        tone="violet"
        value={metrics.interested}
        hint="Etapa actual"
        icon={<UserRound />}
      />
    </div>
  );
}
