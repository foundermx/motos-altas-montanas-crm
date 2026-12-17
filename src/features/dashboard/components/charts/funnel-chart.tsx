"use client";

import { Bar, BarChart, LabelList, Rectangle, XAxis, YAxis, type RectangleProps } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { formatNumber } from "@/lib/utils/format";

import type { FunnelStep } from "../../queries/get-charts";
import { AxisLabelTick } from "./axis-label-tick";

const config = {
  count: { label: "Prospectos", color: "var(--chart-1)" },
} satisfies ChartConfig;

/** Horizontal funnel by semantic stage category. "Perdidos" (not_interested) is reported apart. */
export function FunnelChart({ funnel, lost }: { funnel: FunnelStep[]; lost: number }) {
  return (
    <div className="flex flex-col gap-2">
      <ChartContainer config={config} className="aspect-auto h-52 w-full">
        <BarChart
          data={funnel}
          layout="vertical"
          margin={{ left: 0, right: 40, top: 4, bottom: 4 }}
        >
          <XAxis type="number" hide allowDecimals={false} />
          <YAxis
            type="category"
            dataKey="label"
            tickLine={false}
            axisLine={false}
            width={104}
            tick={<AxisLabelTick />}
          />
          <ChartTooltip cursor={false} content={<ChartTooltipContent hideIndicator />} />
          {/* A custom shape keeps 0-length bars (Recharts drops them otherwise) so every
              category shows its count, 0 included. */}
          <Bar
            dataKey="count"
            fill="var(--color-count)"
            radius={[0, 4, 4, 0]}
            maxBarSize={22}
            shape={(props: RectangleProps) => <Rectangle {...props} />}
          >
            <LabelList
              dataKey="count"
              position="right"
              offset={8}
              className="fill-foreground"
              fontSize={12}
              formatter={(v: unknown) => formatNumber(Number(v))}
            />
          </Bar>
        </BarChart>
      </ChartContainer>
      <p className="text-muted-foreground text-xs">
        Perdidos (no interesados):{" "}
        <span className="text-foreground font-medium tabular-nums">{formatNumber(lost)}</span>
      </p>
    </div>
  );
}
