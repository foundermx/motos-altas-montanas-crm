import { cn } from "@/lib/utils";

/**
 * Dense table container with horizontal scroll and a sticky header.
 * Compose with `Table`/`TableHeader`/... from `@/components/ui/table`.
 */
export function DataTableShell({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "bg-card relative w-full overflow-auto rounded-lg border",
        "[&_thead]:bg-muted/50 [&_thead]:sticky [&_thead]:top-0 [&_thead]:z-10",
        "[&_td]:py-2 [&_th]:h-9 [&_th]:text-xs",
        className,
      )}
    >
      {children}
    </div>
  );
}
