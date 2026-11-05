import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/utils/format";

import type { Bucket } from "../../lib/buckets";
import type { SourceSeries } from "../../queries/get-sources";
import { formatBucketLabel, formatBucketTooltip } from "./format-bucket";

/** Fixed hue order; the query caps the rows so this never runs out. Every row is labeled. */
const COLORS = [
  "var(--chart-1)",
  "var(--chart-3)",
  "var(--chart-2)",
  "var(--chart-5)",
  "var(--chart-4)",
  "var(--muted-foreground)",
];

const ROW = "grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)]";
const TICK_LINE =
  "bg-[linear-gradient(var(--border),var(--border))] bg-[length:1px_100%] bg-center bg-no-repeat";
const MAX_TICKS = 6;
const MAX_DOT = 32;
const MIN_DOT = 8;
const EMPTY_DOT = 4;
/** Floor for the scale, so a period where nothing passes 1 per day doesn't draw every dot huge. */
const MIN_SCALE = 4;

const prospectsLabel = (count: number) =>
  `${formatNumber(count)} ${count === 1 ? "prospecto" : "prospectos"}`;

/** One row per lead source: its total, then a dot per day/week/month, area ∝ count. */
export function SourceTimelineChart({ data, bucket }: { data: SourceSeries[]; bucket: Bucket }) {
  const keys = data[0]?.points.map((p) => p.bucket) ?? [];
  const total = data.reduce((sum, s) => sum + s.count, 0);
  const scale = Math.max(MIN_SCALE, ...data.flatMap((s) => s.points.map((p) => p.count)));
  const step = Math.ceil(keys.length / MAX_TICKS);
  const columns = { gridTemplateColumns: `repeat(${keys.length}, minmax(0, 1fr))` };

  return (
    <div className="flex h-full flex-col">
      <div className="divide-border flex flex-1 flex-col divide-y">
        {data.map((s, i) => {
          const color = COLORS[i % COLORS.length];
          return (
            <div key={s.sourceId ?? s.label} className={cn(ROW, "min-h-16 flex-1")}>
              <div className="min-w-0 self-center py-2 pr-3">
                <p className="text-muted-foreground truncate text-sm" title={s.label}>
                  {s.label}
                </p>
                <p className="text-xl leading-tight font-bold">
                  {formatNumber(s.count)}
                  <span className="text-muted-foreground ml-1.5 text-xs font-normal">
                    {total ? Math.round((s.count / total) * 100) : 0}%
                  </span>
                </p>
              </div>
              <div
                className="grid"
                style={columns}
                role="img"
                aria-label={`${s.label}: ${prospectsLabel(s.count)} en el periodo`}
              >
                {s.points.map((p, j) => {
                  const size = p.count
                    ? Math.max(MIN_DOT, Math.round(MAX_DOT * Math.sqrt(p.count / scale)))
                    : EMPTY_DOT;
                  const cell = (
                    <div
                      key={p.bucket}
                      className={cn(
                        "flex items-center justify-center",
                        j % step === 0 && TICK_LINE,
                      )}
                    >
                      <span
                        className={cn(
                          "shrink-0 rounded-full",
                          p.count ? "ring-card ring-2" : "opacity-40",
                        )}
                        style={{ width: size, height: size, backgroundColor: color }}
                      />
                    </div>
                  );
                  if (!p.count) return cell;
                  return (
                    <Tooltip key={p.bucket}>
                      <TooltipTrigger asChild>{cell}</TooltipTrigger>
                      <TooltipContent>
                        {formatBucketTooltip(p.bucket, bucket)}: {prospectsLabel(p.count)}
                      </TooltipContent>
                    </Tooltip>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className={ROW} aria-hidden>
        <span />
        <div className="grid pt-2" style={columns}>
          {keys.map((key, j) => (
            <span
              key={key}
              className="text-muted-foreground flex justify-center text-sm whitespace-nowrap"
            >
              {j % step === 0 ? formatBucketLabel(key, bucket) : null}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
