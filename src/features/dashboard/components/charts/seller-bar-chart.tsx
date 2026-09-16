"use client";

import { Bar, BarChart, LabelList, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { formatNumber } from "@/lib/utils/format";

import type { SellerPoint } from "../../queries/get-charts";

type Props = {
  data: SellerPoint[];
  /** Series label shown in the tooltip ("Prospectos" / "Ventas"). */
  label: string;
  color?: string;
};

/** Horizontal ranking per seller. Height grows with the number of sellers so labels never collide. */
export function SellerBarChart({ data, label, color = "var(--chart-3)" }: Props) {
  const config = { count: { label, color } } satisfies ChartConfig;
  const height = Math.max(120, Math.min(360, data.length * 30 + 16));

  return (
    <ChartContainer config={config} className="aspect-auto w-full" style={{ height }}>
      <BarChart data={data} layout="vertical" margin={{ left: 0, right: 36, top: 4, bottom: 4 }}>
        <XAxis type="number" hide allowDecimals={false} />
        <YAxis
          type="category"
          dataKey="name"
          tickLine={false}
          axisLine={false}
          width={110}
          tick={{ fontSize: 12 }}
          tickFormatter={(v: string) => (v.length > 16 ? `${v.slice(0, 15)}…` : v)}
        />
        <ChartTooltip cursor={false} content={<ChartTooltipContent hideIndicator />} />
        <Bar dataKey="count" fill="var(--color-count)" radius={[0, 4, 4, 0]} maxBarSize={20}>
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
  );
}
