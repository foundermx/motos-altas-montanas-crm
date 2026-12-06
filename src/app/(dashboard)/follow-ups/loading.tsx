import { AppHeader } from "@/components/layout/app-header";
import { Skeleton } from "@/components/ui/skeleton";

export default function FollowUpsLoading() {
  return (
    <>
      <AppHeader title="Seguimientos" />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <div className="flex min-h-11 flex-col justify-center gap-2 px-5">
          <Skeleton className="h-4 w-72" />
        </div>
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-11 w-72 rounded-full" />
          <Skeleton className="h-11 w-36 rounded-full" />
        </div>
        <div className="space-y-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-2xl" />
          ))}
        </div>
      </div>
    </>
  );
}
