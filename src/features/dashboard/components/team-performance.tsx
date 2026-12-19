import Link from "next/link";

import { StatusBadge } from "@/components/shared/status-badge";
import { formatFolio, type TemperatureLabels } from "@/features/prospects/prospect-labels";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/utils/format";

import type { CancellationItem, TemperatureTransition } from "../queries/get-team-performance";

const RANK = { cold: 0, warm: 1, hot: 2 } as const;

/** Temperature moves in the period, upgrades first (e.g. "Frío → Tibio · 12"). */
export function TemperatureTransitionsList({
  data,
  labels,
}: {
  data: TemperatureTransition[];
  labels: TemperatureLabels;
}) {
  return (
    <ul className="flex flex-col gap-2 py-2">
      {[...data]
        .sort(
          (a, b) => RANK[b.to] - RANK[b.from] - (RANK[a.to] - RANK[a.from]) || b.count - a.count,
        )
        .map((t) => {
          const up = RANK[t.to] > RANK[t.from];
          return (
            <li key={`${t.from}-${t.to}`} className="flex items-center justify-between text-sm">
              <span>
                <StatusBadge label={labels[t.from].label} color={labels[t.from].color} size="sm" />
                <span className={cn("mx-1.5", "text-muted-foreground")}>{up ? "↑" : "↓"}</span>
                <StatusBadge label={labels[t.to].label} color={labels[t.to].color} size="sm" />
              </span>
              <span className="font-medium tabular-nums">{t.count}</span>
            </li>
          );
        })}
    </ul>
  );
}

export function CancellationsList({ items }: { items: CancellationItem[] }) {
  return (
    <ul className="flex flex-col divide-y">
      {items.map((c) => (
        <li key={c.id} className="flex flex-col gap-0.5 py-2 text-sm">
          <div className="flex items-baseline justify-between gap-2">
            <Link href={`/prospects/${c.id}`} className="truncate font-medium hover:underline">
              <span className="text-muted-foreground mr-1 font-mono text-xs">
                {formatFolio(c.folio)}
              </span>
              {c.name}
            </Link>
            <span className="text-muted-foreground shrink-0 text-xs">{formatDate(c.lostAt)}</span>
          </div>
          <p className="text-muted-foreground line-clamp-2">{c.reason}</p>
          {c.sellerName ? <span className="text-xs">{c.sellerName}</span> : null}
        </li>
      ))}
    </ul>
  );
}
