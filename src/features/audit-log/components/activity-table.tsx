"use client";

import Link from "next/link";
import { useState } from "react";

import { UserAvatar } from "@/components/shared/user-avatar";
import { Card, CardContent } from "@/components/ui/card";

import { actionLabel, entityHref, entityTypeLabel } from "../action-labels";
import type { ActivityRow } from "../activity-row";
import { ActivityChangesSummary } from "./activity-changes";
import { ActivityDetailDialog } from "./activity-detail-dialog";

/** Audit feed by day: who did what, on what, and the change right under it. */
export function ActivityTable({ items }: { items: ActivityRow[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = items.find((r) => r.id === selectedId) ?? null;
  // Newest first already: rows of one day are contiguous.
  const days: { label: string; rows: ActivityRow[] }[] = [];
  for (const row of items) {
    const last = days.at(-1);
    if (last?.label === row.dayLabel) last.rows.push(row);
    else days.push({ label: row.dayLabel, rows: [row] });
  }

  return (
    <div className="flex flex-col gap-6">
      {days.map((day) => (
        <section key={day.label} className="flex flex-col gap-2">
          <h2 className="px-5 text-lg font-semibold first-letter:uppercase">{day.label}</h2>
          <Card>
            <CardContent>
              <ul className="divide-y">
                {day.rows.map((row) => (
                  <ActivityItem key={row.id} row={row} onOpen={() => setSelectedId(row.id)} />
                ))}
              </ul>
            </CardContent>
          </Card>
        </section>
      ))}
      <ActivityDetailDialog row={selected} onOpenChange={(o) => !o && setSelectedId(null)} />
    </div>
  );
}

function ActivityItem({ row, onOpen }: { row: ActivityRow; onOpen: () => void }) {
  const href = entityHref(row.entityType, row.entityId);
  const actor = row.actor?.name ?? "Sistema";
  const label = row.entityLabel ?? row.entityId;
  return (
    <li className="flex gap-3 py-3 first:pt-0 last:pb-0" data-activity-id={row.id}>
      <UserAvatar name={actor} image={row.actor?.image} className="size-9 max-sm:hidden" />
      <div className="min-w-0 flex-1">
        <p>
          <span className="font-medium">{actor}</span>{" "}
          <span className="text-muted-foreground">
            · {actionLabel(row.action)} · {entityTypeLabel(row.entityType)}
          </span>{" "}
          {href ? (
            <Link href={href} className="font-medium underline-offset-4 hover:underline">
              {label}
            </Link>
          ) : (
            label
          )}
        </p>
        {row.changes && Object.keys(row.changes).length > 0 ? (
          <div className="mt-1.5">
            <ActivityChangesSummary changes={row.changes} />
          </div>
        ) : null}
      </div>
      <div className="text-muted-foreground flex shrink-0 flex-col items-end text-sm sm:flex-row-reverse sm:items-baseline sm:gap-4">
        <time dateTime={row.createdAt} title={row.createdAtLabel} className="tabular-nums">
          {row.timeLabel}
        </time>
        <button
          type="button"
          onClick={onOpen}
          className="hover:text-foreground min-h-9 underline-offset-4 hover:underline sm:min-h-0"
        >
          Ver detalle
        </button>
      </div>
    </li>
  );
}
