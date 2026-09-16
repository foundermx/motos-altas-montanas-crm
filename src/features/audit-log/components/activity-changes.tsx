import { Badge } from "@/components/ui/badge";

import { summarizeChanges, type ChangeSummary } from "../action-labels";
import type { ActivityRow } from "../activity-row";

const MAX_CHIPS = 3;

/** Up to 3 `Campo: antes → después` chips plus a `+N` overflow badge. */
export function ActivityChangesSummary({ changes }: { changes: ActivityRow["changes"] }) {
  const all = summarizeChanges(changes);
  if (all.length === 0) return <span className="text-muted-foreground">—</span>;
  const shown = all.slice(0, MAX_CHIPS);
  const rest = all.length - shown.length;
  return (
    <div className="flex max-w-md flex-wrap gap-1">
      {shown.map((c) => (
        <ChangeChip key={c.field} change={c} />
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

function ChangeChip({ change }: { change: ChangeSummary }) {
  const text = `${change.label}: ${change.from} → ${change.to}`;
  return (
    <Badge variant="outline" className="max-w-56 font-normal" title={text}>
      <span className="truncate">
        <span className="text-muted-foreground">{change.label}:</span> {change.from}{" "}
        <span aria-hidden>→</span>
        <span className="sr-only">a</span> {change.to}
      </span>
    </Badge>
  );
}
