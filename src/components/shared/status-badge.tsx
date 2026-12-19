import { cn } from "@/lib/utils";

type Props = {
  label: string;
  /** CSS color of the dot (a `--stage-*`/`--temp-*` token). Falls back to a neutral one. */
  color?: string | null;
  className?: string;
  size?: "sm" | "md";
};

/** Bordered pill: colored dot, soft tint and text leaning to the color (AA on both themes). */
export function StatusBadge({ label, color, className, size = "md" }: Props) {
  const c = color ?? "var(--stage-not_interested)";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap",
        size === "sm" ? "px-2.5 py-0.5 text-[0.8125rem]" : "px-3 py-1 text-sm",
        className,
      )}
      style={{
        borderColor: `color-mix(in oklch, ${c} 50%, transparent)`,
        backgroundColor: `color-mix(in oklch, ${c} 18%, transparent)`,
        color: `color-mix(in oklch, ${c} 45%, var(--foreground))`,
      }}
    >
      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: c }} aria-hidden />
      {label}
    </span>
  );
}
