import { Skeleton } from "@/components/ui/skeleton";

const COLUMNS = [4, 3, 5, 2, 3, 2];

/** Placeholder board while the RSC page streams (route `loading.tsx`). */
export function PipelineBoardSkeleton() {
  return (
    <div
      className="flex h-[calc(100svh-17.25rem)] min-h-[24rem] gap-3 overflow-x-hidden pb-2 md:h-[calc(100svh-15.25rem)]"
      aria-busy
    >
      {COLUMNS.map((cards, i) => (
        <div
          key={i}
          className="bg-foreground/4 ring-transparent rounded-group flex w-[320px] shrink-0 flex-col gap-2.5 p-2.5 ring-1"
        >
          <div className="flex items-center justify-between px-1 py-1">
            <Skeleton className="h-5 w-24 rounded-full" />
            <Skeleton className="h-4 w-6" />
          </div>
          {Array.from({ length: cards }).map((_, j) => (
            <div key={j} className="bg-card flex flex-col gap-2 rounded-lg border p-2.5">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-3 w-2/3" />
              <div className="flex items-center gap-2">
                <Skeleton className="size-5 rounded-full" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
