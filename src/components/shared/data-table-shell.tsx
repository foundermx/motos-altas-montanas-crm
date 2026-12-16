import { cn } from "@/lib/utils";

/**
 * List of rounded rows with horizontal scroll, styled by `.data-rows` in globals.css. It is a size
 * container: hide columns with `@…:table-cell` on the room the table gets, sidebar or not.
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
    <div className={cn("data-rows @container relative w-full overflow-auto", className)}>
      {children}
    </div>
  );
}
