import type { TemperatureLabels } from "@/features/prospects/prospect-labels";
import { formatNumber } from "@/lib/utils/format";

import type { TemperaturePoint } from "../queries/get-lead-health";

/** Three horizontal bars (Frío / Tibio / Caliente) with count and share. */
export function TemperatureBars({
  data,
  labels,
}: {
  data: TemperaturePoint[];
  labels: TemperatureLabels;
}) {
  const total = data.reduce((sum, d) => sum + d.count, 0);
  return (
    <ul className="flex flex-col gap-3 py-2">
      {data.map((d) => {
        const pct = total === 0 ? 0 : Math.round((d.count / total) * 100);
        return (
          <li key={d.temperature} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-medium">{labels[d.temperature].label}</span>
              <span className="text-muted-foreground tabular-nums">
                {formatNumber(d.count)} · {pct}%
              </span>
            </div>
            <div className="bg-muted h-2 overflow-hidden rounded-full">
              <div
                className="h-full rounded-full"
                style={{ width: `${pct}%`, backgroundColor: labels[d.temperature].color }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
