import type { LucideIcon } from "lucide-react";
import {
  AlarmClock,
  CalendarClock,
  Percent,
  Sparkles,
  ThumbsDown,
  Trophy,
  UserRound,
  Users,
} from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { formatNumber, formatPercent } from "@/lib/utils/format";
import { cn } from "@/lib/utils";

import { CONVERSION_RATE_LABEL } from "../lib/metrics";
import type { DashboardMetrics } from "../queries/get-metrics";

type Kpi = {
  key: keyof DashboardMetrics;
  label: string;
  hint: string;
  icon: LucideIcon;
  value: string;
  tone?: "default" | "warning";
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
    },
    {
      key: "newInPeriod",
      label: "Nuevos",
      hint: periodLabel,
      icon: Sparkles,
      value: formatNumber(metrics.newInPeriod),
    },
    {
      key: "interested",
      label: "Interesados",
      hint: "Etapa actual",
      icon: UserRound,
      value: formatNumber(metrics.interested),
    },
    {
      key: "inFollowUp",
      label: "En seguimiento",
      hint: "Etapa actual",
      icon: CalendarClock,
      value: formatNumber(metrics.inFollowUp),
    },
    {
      key: "notInterested",
      label: "No interesados",
      hint: "Etapa actual",
      icon: ThumbsDown,
      value: formatNumber(metrics.notInterested),
    },
    {
      key: "converted",
      label: "Convertidos",
      hint: periodLabel,
      icon: Trophy,
      value: formatNumber(metrics.converted),
    },
    {
      key: "conversionRate",
      label: "Tasa de conversión",
      hint: CONVERSION_RATE_LABEL,
      icon: Percent,
      value: formatPercent(metrics.conversionRate),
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
      tone: metrics.overdueFollowUps > 0 ? "warning" : "default",
    },
  ];

  return (
    <div
      className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-8"
      data-testid="metric-cards"
    >
      {kpis.map((k) => (
        <Card key={k.key} size="sm" className="gap-0 overflow-hidden">
          <CardContent className="flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <span className="text-muted-foreground min-w-0 truncate text-xs font-medium">
                {k.label}
              </span>
              <span
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-full",
                  k.tone === "warning"
                    ? "bg-destructive/10 text-destructive"
                    : "bg-primary/10 text-primary",
                )}
                aria-hidden
              >
                <k.icon className="size-3.5" />
              </span>
            </div>
            <div className="text-2xl leading-none font-semibold tracking-tight tabular-nums">
              {k.value}
            </div>
            <div
              className={cn(
                "truncate text-xs",
                k.tone === "warning" ? "text-destructive" : "text-muted-foreground",
              )}
            >
              {k.hint}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
