"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

import type { BranchPoint } from "../../queries/get-charts";

const config = {
  openCount: { label: "Activos", color: "var(--chart-3)" },
  newCount: { label: "Nuevos", color: "var(--chart-2)" },
  convertedCount: { label: "Ventas", color: "var(--chart-4)" },
  pendingFollowUps: { label: "Pendientes", color: "var(--chart-1)" },
} satisfies ChartConfig;

/** Grouped bars per branch (tenant-wide roles only). */
export function BranchComparisonChart({ data }: { data: BranchPoint[] }) {
  return (
    <div className="w-full overflow-x-auto">
      <ChartContainer
        config={config}
        className="aspect-auto h-64"
        style={{ minWidth: Math.max(320, data.length * 120) }}
      >
        <BarChart data={data} margin={{ left: -20, right: 4, top: 8 }} barGap={2}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="name" tickLine={false} axisLine={false} tickMargin={6} interval={0} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={40} />
          <ChartTooltip cursor={{ fillOpacity: 0.4 }} content={<ChartTooltipContent />} />
          <ChartLegend content={<ChartLegendContent className="flex-wrap gap-y-1" />} />
          <Bar
            dataKey="openCount"
            fill="var(--color-openCount)"
            radius={[4, 4, 0, 0]}
            maxBarSize={24}
          />
          <Bar
            dataKey="newCount"
            fill="var(--color-newCount)"
            radius={[4, 4, 0, 0]}
            maxBarSize={24}
          />
          <Bar
            dataKey="convertedCount"
            fill="var(--color-convertedCount)"
            radius={[4, 4, 0, 0]}
            maxBarSize={24}
          />
          <Bar
            dataKey="pendingFollowUps"
            fill="var(--color-pendingFollowUps)"
            radius={[4, 4, 0, 0]}
            maxBarSize={24}
          />
        </BarChart>
      </ChartContainer>
    </div>
  );
}
