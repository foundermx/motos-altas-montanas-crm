import Link from "next/link";

import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/utils/format";

/** Color of the icon and of the light behind the tile (decorative; `red` is the alert). */
const TONES = {
  orange: "[--tone:var(--primary)]",
  green: "[--tone:var(--success)]",
  blue: "[--tone:var(--color-sky-500)]",
  violet: "[--tone:var(--color-indigo-500)]",
  lilac: "[--tone:var(--chart-3)]",
  red: "[--tone:var(--destructive)]",
} as const;

type Props = {
  label: string;
  /** Numbers are formatted here; pass a string when it needs its own format (percent, "—"). */
  value: number | string;
  hint?: string;
  /** Decorative, rendered next to the label. */
  icon: React.ReactNode;
  tone?: keyof typeof TONES;
  /** Something needs attention (overdue): the number turns red. */
  alert?: boolean;
  /** Makes the whole tile a link to what it counts. */
  href?: string;
  className?: string;
};

/** Summary tile: big number on top, icon + label under it, then a short hint. */
export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "orange",
  alert = false,
  href,
  className,
}: Props) {
  return (
    <Card
      size="sm"
      className={cn(
        "stat-glow relative min-w-0 max-sm:[--card-spacing:--spacing(4)]",
        href && "has-[a:focus-visible]:ring-ring hover:bg-accent/40 transition-colors",
        TONES[alert ? "red" : tone],
        className,
      )}
    >
      <CardContent className="flex flex-col">
        {/* Label stays first in the DOM so it is read before the number. */}
        <p className="flex min-w-0 items-start gap-2 text-sm leading-snug sm:items-center sm:text-base">
          <span className="flex shrink-0 text-(--tone) max-sm:hidden [&_svg]:size-5" aria-hidden>
            {icon}
          </span>
          {href ? (
            <Link href={href} className="outline-none after:absolute after:inset-0">
              {label}
            </Link>
          ) : (
            <span>{label}</span>
          )}
        </p>
        <p
          className={cn(
            "order-first mb-2 text-3xl leading-none font-bold tracking-tight md:text-4xl",
            alert && "text-destructive",
          )}
        >
          {typeof value === "number" ? formatNumber(value) : value}
        </p>
        {hint ? <p className="text-muted-foreground mt-1 truncate text-sm">{hint}</p> : null}
      </CardContent>
    </Card>
  );
}
