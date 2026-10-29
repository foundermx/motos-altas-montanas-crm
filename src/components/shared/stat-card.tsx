import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/utils/format";

/** Decorative icon tints (categorical, not status). */
const TONES = {
  orange: "bg-primary/10 text-primary",
  green: "bg-success/15 text-success",
  blue: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  violet: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
  gray: "bg-muted text-muted-foreground",
} as const;

type Props = {
  label: string;
  value: number;
  hint?: string;
  /** Decorative, rendered inside the tinted circle. */
  icon: React.ReactNode;
  tone?: keyof typeof TONES;
};

/** Summary card: tinted icon + label, big number and a short hint. */
export function StatCard({ label, value, hint, icon, tone = "orange" }: Props) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4">
        <span
          className={cn(
            "flex size-12 shrink-0 items-center justify-center rounded-full [&_svg]:size-5",
            TONES[tone],
          )}
          aria-hidden
        >
          {icon}
        </span>
        <div className="min-w-0">
          <p className="truncate font-medium">{label}</p>
          <p className="text-2xl leading-tight font-semibold tabular-nums">{formatNumber(value)}</p>
          {hint ? <p className="text-muted-foreground truncate text-xs">{hint}</p> : null}
        </div>
      </CardContent>
    </Card>
  );
}
