import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import { summarizeChanges, type ChangeSummary } from "../action-labels";
import type { ActivityRow } from "../activity-row";

const MAX_CHIPS = 3;

/** Up to 3 `Campo: antes → después` chips plus a `+N` overflow badge. */
export function ActivityChangesSummary({
  changes,
  chipClassName,
}: {
  changes: ActivityRow["changes"];
  /** Tints the chips (e.g. with the entity's color); neutral outline by default. */
  chipClassName?: string;
}) {
  const all = summarizeChanges(changes);
  if (all.length === 0) return <span className="text-muted-foreground">—</span>;
  const shown = all.slice(0, MAX_CHIPS);
  const rest = all.length - shown.length;
  return (
    <div className="flex max-w-md flex-wrap gap-1">
      {shown.map((c) => (
        <ChangeChip key={c.field} change={c} className={chipClassName} />
      ))}
      {rest > 0 ? (
        <Badge
          variant="secondary"
          title={all
            .slice(MAX_CHIPS)
            .map((c) => c.label)
            .join(", ")}
        >
          +{rest}
        </Badge>
      ) : null}
    </div>
  );
}

function ChangeChip({ change, className }: { change: ChangeSummary; className?: string }) {
  const text = `${change.label}: ${change.from} → ${change.to}`;
  return (
    <Badge variant="outline" className={cn("max-w-56 font-normal", className)} title={text}>
      <span className="truncate">
        <span className="opacity-70">{change.label}:</span> {change.from} <span aria-hidden>→</span>
        <span className="sr-only">a</span> {change.to}
      </span>
    </Badge>
  );
}
