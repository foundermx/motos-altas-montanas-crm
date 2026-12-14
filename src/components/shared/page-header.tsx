import { cn } from "@/lib/utils";

type Props = {
  /** Only on detail pages; everywhere else the title lives in `AppHeader`. */
  title?: string;
  description?: string;
  /** Avatar or icon next to the title. */
  leading?: React.ReactNode;
  /** Right-aligned actions (buttons, links). */
  actions?: React.ReactNode;
  className?: string;
};

export function PageHeader({ title, description, leading, actions, className }: Props) {
  return (
    // Detail pages (`leading`) go side by side only when their own width fits title and actions:
    // squeezed next to the actions on a tablet, the title broke one word per line.
    <div className={cn(leading && "@container", className)}>
      <div
        className={cn(
          "flex flex-col gap-3",
          leading
            ? "@3xl:flex-row @3xl:items-center @3xl:justify-between"
            : "sm:flex-row sm:items-center sm:justify-between",
        )}
      >
        {/* Text straight on the panel lines up with the content inside its cards and pill buttons
          (px-5), which also keeps it clear of the panel's rounded corner. The 44px band matches the
          action buttons, so pages with and without actions start at the same height. */}
        <div className="flex min-h-11 min-w-0 items-center gap-4 px-5">
          {leading}
          <div className="min-w-0 space-y-1">
            {title ? (
              <h1 className="text-2xl font-bold tracking-tight break-words md:text-3xl">{title}</h1>
            ) : null}
            {description ? (
              <p className="text-muted-foreground text-base font-medium">{description}</p>
            ) : null}
          </div>
        </div>
        {actions ? (
          <div
            className={cn(
              "flex shrink-0 flex-wrap items-center gap-2",
              // Detail pages: stacked (phones, tablets), the stage select and buttons line up with
              // the title. List pages keep theirs flush with the filters and cards below.
              leading && "@max-3xl:px-5",
            )}
          >
            {actions}
          </div>
        ) : null}
      </div>
    </div>
  );
}
