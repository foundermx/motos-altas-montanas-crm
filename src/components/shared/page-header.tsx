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
      className={cn("flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between", className)}
    >
      <div className="flex min-w-0 items-center gap-4">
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
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
