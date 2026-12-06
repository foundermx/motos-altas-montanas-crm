import { cn } from "@/lib/utils";

/**
 * List of rounded rows with horizontal scroll, styled by `.data-rows` in globals.css.
 * Compose with `Table`/`TableHeader`/... from `@/components/ui/table`.
 */
export function DataTableShell({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={cn("data-rows relative w-full overflow-auto", className)}>{children}</div>;
}
