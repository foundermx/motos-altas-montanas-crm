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

import type { DeletedMonthPoint } from "../../queries/get-lead-health";
import { formatBucketLabel, formatBucketTooltip } from "./format-bucket";

const config = {
  manual: { label: "Por gerente", color: "var(--chart-1)" },
  inactivity: { label: "Por inactividad", color: "var(--chart-3)" },
} satisfies ChartConfig;

/** Stacked monthly bars: prospects deleted by a manager vs. by the inactivity job. */
export function DeletedByMonthChart({ data }: { data: DeletedMonthPoint[] }) {
  return (
    <ChartContainer config={config} className="aspect-auto h-56 w-full">
      <BarChart data={data} margin={{ left: -20, right: 8, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="month"
          tickLine={false}
          axisLine={false}
          tickMargin={6}
          tickFormatter={(v: string) => formatBucketLabel(v, "month")}
        />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={40} />
        <ChartTooltip
          content={
            <ChartTooltipContent labelFormatter={(v) => formatBucketTooltip(String(v), "month")} />
          }
        />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="manual" stackId="deleted" fill="var(--color-manual)" radius={[0, 0, 4, 4]} />
        <Bar
          dataKey="inactivity"
          stackId="deleted"
          fill="var(--color-inactivity)"
          radius={[4, 4, 0, 0]}
        />
      </BarChart>
    </ChartContainer>
  );
}
