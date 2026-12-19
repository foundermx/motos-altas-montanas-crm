import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/utils/format";

type Props = {
  label: string;
  /** Numbers are formatted here; pass a string when it needs its own format (percent, "—"). */
  value: number | string;
  hint?: string;
  /** Decorative, rendered next to the label. */
  icon: React.ReactNode;
  /** Something needs attention (overdue): the hint turns red. */
  alert?: boolean;
  className?: string;
};

/** Summary tile: big number on top, icon + label under it, then a short hint. */
export function StatCard({ label, value, hint, icon, alert = false, className }: Props) {
  return (
    <Card size="sm" className={cn("min-w-0", className)}>
      <CardContent className="flex flex-col">
        {/* Label stays first in the DOM so it is read before the number. */}
        <p className="flex min-w-0 items-center gap-2 text-sm sm:text-base lg:text-lg">
          <span className="flex shrink-0 text-muted-foreground [&_svg]:size-5" aria-hidden>
            {icon}
          </span>
          <span className="truncate">{label}</span>
        </p>
        <p className="order-first mb-3 text-4xl leading-none font-bold tracking-tight md:text-5xl">
          {typeof value === "number" ? formatNumber(value) : value}
        </p>
        {hint ? (
          <p
            className={cn(
              "mt-1 truncate text-sm",
              alert ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {hint}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
