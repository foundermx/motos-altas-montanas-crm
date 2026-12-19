"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

import type { Bucket } from "../../lib/buckets";
import type { BucketPoint } from "../../queries/get-charts";
import { formatBucketLabel, formatBucketTooltip } from "./format-bucket";

/** One bar per day/week/month. Counts are whole things that happened: bars, never a smooth curve. */
export function PeriodBarChart({
  data,
  bucket,
  label,
}: {
  data: BucketPoint[];
  bucket: Bucket;
  label: string;
}) {
  const config = { count: { label, color: "var(--chart-1)" } } satisfies ChartConfig;
  return (
    <ChartContainer config={config} className="aspect-auto h-56 w-full">
      <BarChart data={data} margin={{ left: -20, right: 4, top: 8 }} barCategoryGap="20%">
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
          cursor={{ fillOpacity: 0.4 }}
          content={
            <ChartTooltipContent labelFormatter={(v) => formatBucketTooltip(String(v), bucket)} />
          }
        />
        <Bar dataKey="count" fill="var(--color-count)" radius={[4, 4, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ChartContainer>
  );
}
