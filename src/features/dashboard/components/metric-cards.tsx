import type { LucideIcon } from "lucide-react";
import {
  AlarmClock,
  CalendarClock,
  Sparkles,
  ThumbsDown,
  Trophy,
  UserRound,
  Users,
} from "lucide-react";

import { StatCard, type StatTone } from "@/components/shared/stat-card";
import { formatNumber } from "@/lib/utils/format";

import type { DashboardMetrics } from "../queries/get-metrics";

/** Shared with the skeleton so streaming causes no layout shift. */
export const METRICS_GRID = "grid grid-cols-2 gap-4 lg:grid-cols-4";

type Kpi = {
  key: keyof DashboardMetrics;
  label: string;
  hint: string;
  icon: LucideIcon;
  value: string;
  tone: StatTone;
  className?: string;
};

export function MetricCards({
  metrics,
  periodLabel,
}: {
  metrics: DashboardMetrics;
  periodLabel: string;
}) {
  const kpis: Kpi[] = [
    {
      key: "totalProspects",
      label: "Prospectos",
      hint: "Total en tu alcance",
      icon: Users,
      value: formatNumber(metrics.totalProspects),
      tone: "orange",
    },
    {
      key: "newInPeriod",
      label: "Creados",
      hint: periodLabel,
      icon: Sparkles,
      value: formatNumber(metrics.newInPeriod),
      tone: "blue",
    },
    {
      key: "interested",
      label: "Interesados",
      hint: "Etapa actual",
      icon: UserRound,
      value: formatNumber(metrics.interested),
      tone: "violet",
    },
    {
      key: "inFollowUp",
      label: "En seguimiento",
      hint: "Etapa actual",
      icon: CalendarClock,
      value: formatNumber(metrics.inFollowUp),
      tone: "lilac",
    },
    {
      key: "notInterested",
      label: "No interesados",
      hint: "Etapa actual",
      icon: ThumbsDown,
      value: formatNumber(metrics.notInterested),
      tone: "gray",
    },
    {
      key: "converted",
      label: "Convertidos",
      hint: periodLabel,
      icon: Trophy,
      value: formatNumber(metrics.converted),
      tone: "green",
    },
    {
      key: "pendingFollowUps",
      label: "Seguimientos pendientes",
      hint:
        metrics.overdueFollowUps > 0
          ? `${formatNumber(metrics.overdueFollowUps)} vencidos`
          : "Sin vencidos",
      icon: AlarmClock,
      value: formatNumber(metrics.pendingFollowUps),
      tone: metrics.overdueFollowUps > 0 ? "red" : "orange",
      className: "col-span-2",
    },
  ];

  return (
    <div className={METRICS_GRID} data-testid="metric-cards">
      {kpis.map((k) => (
        <StatCard
          key={k.key}
          label={k.label}
          value={k.value}
          hint={k.hint}
          icon={<k.icon />}
          tone={k.tone}
          className={k.className}
        />
      ))}
    </div>
  );
}
