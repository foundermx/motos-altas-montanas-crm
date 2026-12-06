import { AppHeader } from "@/components/layout/app-header";
import { Skeleton } from "@/components/ui/skeleton";

/** Group-level fallback for routes without their own loading state (branches, settings, new prospect…). */
export default function DashboardLoading() {
  return (
    <>
      <AppHeader />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <div className="flex min-h-11 flex-col justify-center gap-2 px-5">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-72" />
        </div>
        <Skeleton className="h-64 w-full max-w-4xl" />
      </div>
    </>
  );
}
