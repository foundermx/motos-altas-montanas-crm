import { AppHeader } from "@/components/layout/app-header";
import { PageHeader } from "@/components/shared/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { PipelineBoardSkeleton } from "@/features/pipeline/components/pipeline-board-skeleton";

export default function PipelineLoading() {
  return (
    <>
      <AppHeader />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <PageHeader
          title="Pipeline"
          description="Arrastra los prospectos entre etapas o usa el menú de cada tarjeta."
        />
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-8 w-full sm:w-64" />
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-8 w-44" />
        </div>
        <PipelineBoardSkeleton />
      </div>
    </>
  );
}
