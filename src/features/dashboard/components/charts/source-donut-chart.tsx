"use client";

import { Cell, Pie, PieChart } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { formatNumber } from "@/lib/utils/format";

import type { SourceSlice } from "../../queries/get-sources";

/** Neutral-to-accent ramp; the query caps the slices so this never runs out of colors. */
const COLORS = [
  "var(--chart-1)",
  "var(--chart-3)",
  "var(--chart-5)",
  "var(--chart-2)",
  "var(--chart-4)",
  "var(--muted-foreground)",
];

const key = (s: SourceSlice, i: number) => s.sourceId ?? `other-${i}`;

/** Lead source mix for the period, with the total in the middle and every share as text. */
export function SourceDonutChart({ data }: { data: SourceSlice[] }) {
  const total = data.reduce((acc, s) => acc + s.count, 0);
  const config: ChartConfig = Object.fromEntries(
    data.map((s, i) => [key(s, i), { label: s.label, color: COLORS[i % COLORS.length] }]),
  );
  const rows = data.map((s, i) => ({ ...s, id: key(s, i), fill: COLORS[i % COLORS.length] }));

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative shrink-0">
        <ChartContainer config={config} className="aspect-square h-44 w-44">
          <PieChart>
            <ChartTooltip content={<ChartTooltipContent nameKey="id" hideLabel />} />
            <Pie
              data={rows}
              dataKey="count"
              nameKey="id"
              innerRadius={54}
              outerRadius={80}
              paddingAngle={rows.length > 1 ? 2 : 0}
              strokeWidth={0}
              isAnimationActive={false}
            >
              {rows.map((s) => (
                <Cell key={s.id} fill={s.fill} />
              ))}
            </Pie>
          </PieChart>
        </ChartContainer>
        {/* Centered total: the donut's own label slot, outside the SVG so it inherits theme colors. */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-semibold tabular-nums">{formatNumber(total)}</span>
          <span className="text-muted-foreground text-xs">Total</span>
        </div>
      </div>
      <ul className="grid w-full gap-1.5 text-sm">
        {rows.map((s) => (
          <li key={s.id} className="flex min-w-0 items-center gap-2">
            <span
              className="size-2.5 shrink-0 rounded-[3px]"
              style={{ backgroundColor: s.fill }}
              aria-hidden
            />
            <span className="truncate">{s.label}</span>
            <span className="text-muted-foreground ml-auto shrink-0 tabular-nums">
              {total ? Math.round((s.count / total) * 100) : 0}%
              <span className="ml-1.5 text-xs">({formatNumber(s.count)})</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
