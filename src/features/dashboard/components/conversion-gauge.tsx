import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatPercent } from "@/lib/utils/format";

import { CONVERSION_RATE_LABEL } from "../lib/metrics";

const TICKS = 25;
const SCALE = [0, 25, 50, 75, 100];
const CENTER = { x: 200, y: 200 };
const ARC_RADIUS = 104;

/** Point at `radius` from the center for a 0–100 value, sweeping left to right over the half dial. */
function dial(value: number, radius: number) {
  const angle = Math.PI * (1 - value / 100);
  return {
    x: CENTER.x + radius * Math.cos(angle),
    y: CENTER.y - radius * Math.sin(angle),
  };
}

/** Half dial of rounded ticks. The real number stays as text; the dial only draws it. */
export function ConversionGauge({ value }: { value: number | null }) {
  // More sales than new prospects in a period reads above 100%: the dial tops out, the text doesn't.
  const filled = Math.round((Math.min(value ?? 0, 100) / 100) * TICKS);
  const arcStart = dial(0, ARC_RADIUS);
  const arcEnd = dial(100, ARC_RADIUS);

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Tasa de conversión</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 items-center justify-center">
        <div className="relative w-full max-w-[32rem]">
          <svg viewBox="0 0 400 208" className="w-full" aria-hidden>
            {Array.from({ length: TICKS }, (_, i) => {
              const at = (i / (TICKS - 1)) * 100;
              const from = dial(at, 152);
              const to = dial(at, 192);
              return (
                <line
                  key={i}
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  strokeWidth={13}
                  strokeLinecap="round"
                  className={i < filled ? "stroke-primary" : "stroke-border/70"}
                />
              );
            })}
            {SCALE.map((mark) => {
              const { x, y } = dial(mark, 128);
              return (
                <text
                  key={mark}
                  x={x}
                  y={y - (mark % 100 === 0 ? 6 : 0)}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={15}
                  className="fill-foreground"
                >
                  {mark}
                </text>
              );
            })}
            <path
              d={`M ${arcStart.x} ${arcStart.y} A ${ARC_RADIUS} ${ARC_RADIUS} 0 0 1 ${arcEnd.x} ${arcEnd.y}`}
              fill="none"
              className="stroke-border"
            />
          </svg>
          <div className="absolute inset-x-0 bottom-0 mx-auto flex max-w-[48%] flex-col items-center gap-1 text-center">
            <p className="text-4xl leading-none font-bold tracking-tight md:text-5xl">
              {formatPercent(value)}
            </p>
            <p className="text-muted-foreground text-xs leading-tight md:text-sm">
              {CONVERSION_RATE_LABEL}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
