"use client";

import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

import type { Bucket } from "../../lib/buckets";
import type { BucketPoint } from "../../queries/get-charts";
import { formatBucketLabel, formatBucketTooltip } from "./format-bucket";

const config = {
  count: { label: "Ventas", color: "var(--chart-4)" },
} satisfies ChartConfig;

export function SalesByPeriodChart({ data, bucket }: { data: BucketPoint[]; bucket: Bucket }) {
  return (
    <ChartContainer config={config} className="aspect-auto h-56 w-full">
      <AreaChart data={data} margin={{ left: -20, right: 8, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="bucket"
          tickLine={false}
          axisLine={false}
          tickMargin={6}
          minTickGap={16}
          tickFormatter={(v: string) => formatBucketLabel(v, bucket)}
        />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={40} />
        <ChartTooltip
          cursor={{ strokeDasharray: "3 3" }}
          content={
            <ChartTooltipContent
              indicator="line"
              labelFormatter={(v) => formatBucketTooltip(String(v), bucket)}
            />
          }
        />
        <Area
          dataKey="count"
          type="monotone"
          stroke="var(--color-count)"
          strokeWidth={2}
          fill="var(--color-count)"
          fillOpacity={0.15}
          dot={data.length <= 31 ? { r: 3, strokeWidth: 0, fill: "var(--color-count)" } : false}
          activeDot={{ r: 5 }}
        />
      </AreaChart>
    </ChartContainer>
  );
}
