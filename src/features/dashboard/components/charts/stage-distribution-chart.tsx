"use client";

import { Cell, Pie, PieChart } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { formatNumber } from "@/lib/utils/format";

import type { StageSlice } from "../../queries/get-charts";

/** Donut of the current stage of every prospect in scope, painted with the tenant's stage colors. */
export function StageDistributionChart({ data }: { data: StageSlice[] }) {
  const config: ChartConfig = Object.fromEntries(
    data.map((s) => [s.stageId, { label: s.name, color: s.color }]),
  );
  const total = data.reduce((acc, s) => acc + s.count, 0);

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <ChartContainer config={config} className="aspect-square h-48 w-48 shrink-0">
        <PieChart>
          <ChartTooltip content={<ChartTooltipContent nameKey="stageId" hideLabel />} />
          <Pie
            data={data}
            dataKey="count"
            nameKey="stageId"
            innerRadius={52}
            outerRadius={84}
            paddingAngle={data.length > 1 ? 2 : 0}
            strokeWidth={0}
            isAnimationActive={false}
          >
            {data.map((s) => (
              <Cell key={s.stageId} fill={s.color} />
            ))}
          </Pie>
        </PieChart>
      </ChartContainer>
      <ul className="grid w-full grid-cols-1 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-2">
        {data.map((s) => (
          <li key={s.stageId} className="flex min-w-0 items-center gap-2">
            <span
              className="size-2.5 shrink-0 rounded-[3px]"
              style={{ backgroundColor: s.color }}
              aria-hidden
            />
            <span className="truncate">{s.name}</span>
            <span className="text-muted-foreground ml-auto tabular-nums">
              {formatNumber(s.count)}
              <span className="ml-1 text-xs">
                ({total ? Math.round((s.count / total) * 100) : 0}%)
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
