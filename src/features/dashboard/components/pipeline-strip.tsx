import Link from "next/link";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatNumber } from "@/lib/utils/format";

import type { StageSlice } from "../queries/get-charts";

/**
 * Horizontal read of the pipeline: one tile per tenant stage (ordered as configured), each
 * linking into the Kanban filtered by that stage. Counts are the current stage of every
 * prospect in scope, so the tiles always add up to the total shown at the end.
 */
export function PipelineStrip({ stages }: { stages: StageSlice[] }) {
  const total = stages.reduce((acc, s) => acc + s.count, 0);
  const max = Math.max(...stages.map((s) => s.count), 1);

  return (
    <Card size="sm" className="min-w-0" data-testid="pipeline-strip">
      <CardHeader>
        <CardTitle>Pipeline</CardTitle>
        <CardDescription>Etapa actual de los prospectos en tu alcance</CardDescription>
      </CardHeader>
      <CardContent>
        {stages.length === 0 ? (
          <p className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
            Sin etapas configuradas
          </p>
        ) : (
          <>
            <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {stages.map((s) => (
                <li key={s.stageId} className="min-w-0">
                  <Link
                    href={`/prospects?stageId=${s.stageId}`}
                    className="ring-offset-background focus-visible:ring-ring bg-muted/40 hover:bg-muted group flex h-full flex-col gap-2 rounded-lg border p-3 transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: s.color }}
                        aria-hidden
                      />
                      <span className="text-muted-foreground truncate text-xs font-medium">
                        {s.name}
                      </span>
                    </span>
                    <span className="text-xl font-semibold tabular-nums">
                      {formatNumber(s.count)}
                    </span>
                    {/* Share of the biggest stage — a visual weight, not a progress value. */}
                    <span className="bg-border h-1 w-full overflow-hidden rounded-full" aria-hidden>
                      <span
                        className="block h-full rounded-full"
                        style={{
                          width: `${Math.round((s.count / max) * 100)}%`,
                          backgroundColor: s.color,
                        }}
                      />
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
            <p className="text-muted-foreground mt-3 flex items-center justify-between border-t pt-3 text-sm">
              <span>Total en pipeline</span>
              <span className="text-foreground font-semibold tabular-nums">
                {formatNumber(total)}
              </span>
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
