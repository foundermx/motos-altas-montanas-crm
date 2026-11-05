import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import { METRICS_GRID } from "./metric-cards";

export function MetricCardsSkeleton() {
  return (
    <div className={METRICS_GRID} aria-hidden>
      {Array.from({ length: 7 }).map((_, i) => (
        <Card key={i} size="sm" className={cn("gap-1", i === 6 && "col-span-2")}>
          <CardContent className="flex flex-col gap-2">
            <Skeleton className="h-12 w-20" />
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-4 w-32" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function ChartCardSkeleton({ className }: { className?: string }) {
  return (
    <Card className={className} aria-hidden>
      <CardHeader>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-56" />
      </CardHeader>
      <CardContent>
        <Skeleton className="h-64 w-full" />
      </CardContent>
    </Card>
  );
}

/** Mirrors the real layout (pairs, pipeline strip, pairs) so streaming causes no layout shift. */
export function ChartsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="flex flex-col gap-4" aria-hidden>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartCardSkeleton />
        <ChartCardSkeleton />
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {Array.from({ length: Math.max(count - 2, 2) }).map((_, i) => (
          <ChartCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}
