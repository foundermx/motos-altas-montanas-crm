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
    <div
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      {/* Text straight on the panel lines up with the content inside its cards and pill buttons
          (px-5), which also keeps it clear of the panel's rounded corner. The 44px band matches the
          action buttons, so pages with and without actions start at the same height. */}
      <div className="flex min-h-11 min-w-0 items-center gap-4 px-5">
        {leading}
        <div className="min-w-0 space-y-1">
          {title ? (
            <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{title}</h1>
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
            // Detail pages: on phones the status badge and buttons wrap under the avatar, so they
            // share its line. List pages keep theirs flush with the filters and cards below.
            leading && "max-sm:px-5",
          )}
        >
          {actions}
        </div>
      ) : null}
    </div>
  );
}
