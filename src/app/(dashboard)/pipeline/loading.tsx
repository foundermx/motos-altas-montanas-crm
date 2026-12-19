import { AppHeader } from "@/components/layout/app-header";
import { Skeleton } from "@/components/ui/skeleton";
import { PipelineBoardSkeleton } from "@/features/pipeline/components/pipeline-board-skeleton";

export default function PipelineLoading() {
  return (
    <>
      <AppHeader title="Pipeline" />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-8 w-full sm:w-64" />
          <Skeleton className="h-11 w-44 rounded-full" />
          <Skeleton className="h-11 w-44 rounded-full" />
        </div>
        <PipelineBoardSkeleton />
      </div>
    </>
  );
}
