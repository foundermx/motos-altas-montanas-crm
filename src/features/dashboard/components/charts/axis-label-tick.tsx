type Props = {
  x?: number | string;
  y?: number | string;
  textAnchor?: "start" | "middle" | "end" | "inherit";
  payload?: { value?: unknown };
};

/** Labels longer than this are cut with "…" (ponytail: a character cap, not a measured width). */
const MAX_CHARS = 16;

/**
 * Category-axis label on a single line. Recharts' default tick splits a label wider than the
 * axis into one <tspan> per word, which copy and screen readers read as "Enseguimiento".
 * A cut label keeps its full text in <title>.
 */
export function AxisLabelTick({ x, y, textAnchor = "end", payload }: Props) {
  const value = String(payload?.value ?? "");
  const label = value.length > MAX_CHARS ? `${value.slice(0, MAX_CHARS - 1)}…` : value;
  return (
    <text
      x={x}
      y={y}
      dy="0.355em"
      textAnchor={textAnchor}
      fontSize={12}
      className="fill-foreground"
    >
      {label !== value ? <title>{value}</title> : null}
      {label}
    </text>
  );
}
