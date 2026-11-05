import { cn } from "@/lib/utils";

type Props = {
  label: string;
  /** Any CSS color from a catalog (hex). Falls back to a neutral dot. */
  color?: string | null;
  className?: string;
  size?: "sm" | "md";
};

/** Colored dot + label. Used for pipeline stages and catalog items with colors. */
export function StatusBadge({ label, color, className, size = "md" }: Props) {
  const c = color ?? "#94a3b8";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap",
        size === "sm" ? "px-2.5 py-0.5 text-[0.8125rem]" : "px-3 py-1 text-sm",
        className,
      )}
      style={{ borderColor: `${c}55`, backgroundColor: `${c}14`, color: c }}
    >
      <span className="size-2 rounded-full" style={{ backgroundColor: c }} aria-hidden />
      {label}
    </span>
  );
}
