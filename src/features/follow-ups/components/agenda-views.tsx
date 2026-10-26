import { format, isToday } from "date-fns";
import { es } from "date-fns/locale";
import { CalendarCheck } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import {
  AGENDA_BUCKET_LABELS,
  AGENDA_BUCKETS,
  type AgendaBucket,
  type Bucketed,
  type WeekDay,
} from "../services/bucket-follow-ups";
import { FollowUpItem, type FollowUpItemData } from "./follow-up-item";

const BUCKET_STYLES: Record<AgendaBucket, string> = {
  overdue: "text-destructive",
  today: "text-primary",
  upcoming: "",
  later: "text-muted-foreground",
};

export function AgendaSummary({ counts }: { counts: Record<AgendaBucket, number> }) {
  return (
    <div className="flex flex-wrap gap-2">
      {AGENDA_BUCKETS.map((b) => (
        <Badge key={b} variant="outline" className={cn("gap-1.5 py-1", BUCKET_STYLES[b])}>
          <span className="font-semibold tabular-nums">{counts[b]}</span>
          {AGENDA_BUCKET_LABELS[b]}
        </Badge>
      ))}
    </div>
  );
}

export function AgendaList({
  buckets,
  showBuckets,
}: {
  buckets: Bucketed<FollowUpItemData>;
  showBuckets: boolean;
}) {
  const total = AGENDA_BUCKETS.reduce((n, b) => n + buckets[b].length, 0);
  if (total === 0) {
    return (
      <EmptyState
        icon={CalendarCheck}
        title="Nada por hacer con estos filtros"
        description="Programa seguimientos desde la ficha de cada prospecto."
      />
    );
  }
  if (!showBuckets) {
    const all = AGENDA_BUCKETS.flatMap((b) => buckets[b]);
    return (
      <ul className="flex flex-col gap-2">
        {all.map((item) => (
          <FollowUpItem key={item.id} item={item} formContext={null} />
        ))}
      </ul>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      {AGENDA_BUCKETS.filter((b) => buckets[b].length > 0).map((b) => (
        <section key={b} className="flex flex-col gap-2">
          <h2 className={cn("text-sm font-semibold", BUCKET_STYLES[b])}>
            {AGENDA_BUCKET_LABELS[b]}{" "}
            <span className="text-muted-foreground font-normal tabular-nums">
              ({buckets[b].length})
            </span>
          </h2>
          <ul className="flex flex-col gap-2">
            {buckets[b].map((item) => (
              <FollowUpItem key={item.id} item={item} formContext={null} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function AgendaWeek({ days }: { days: WeekDay<FollowUpItemData>[] }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
      <div className="grid min-w-[980px] grid-cols-7 gap-2">
        {days.map((day) => {
          const today = isToday(day.date);
          return (
            <div
              key={day.date.toISOString()}
              className={cn(
                "flex min-h-[320px] flex-col rounded-lg border",
                today && "border-primary/50 bg-primary/5",
              )}
            >
              <div
                className={cn(
                  "border-b px-2 py-1.5 text-xs font-medium capitalize",
                  today && "text-primary",
                )}
              >
                {format(day.date, "EEE d", { locale: es })}
                <span className="text-muted-foreground ml-1 font-normal tabular-nums">
                  ({day.items.length})
                </span>
              </div>
              <ul className="flex flex-col gap-1.5 p-1.5">
                {day.items.map((item) => (
                  <FollowUpItem key={item.id} item={item} formContext={null} compact />
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Kanban of pending tasks by urgency (Vencidos · Hoy · Próximos 7 días · Después). Each card
 * keeps its actions (complete, reschedule) so the seller works the board left to right.
 */
export function AgendaBoard({ buckets }: { buckets: Bucketed<FollowUpItemData> }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
      <div className="grid min-w-[960px] grid-cols-4 gap-3">
        {AGENDA_BUCKETS.map((b) => (
          <section
            key={b}
            className="bg-muted/40 flex min-h-40 flex-col gap-2 rounded-lg border p-2"
            aria-label={AGENDA_BUCKET_LABELS[b]}
          >
            <h2 className={cn("px-1 text-sm font-semibold", BUCKET_STYLES[b])}>
              {AGENDA_BUCKET_LABELS[b]}{" "}
              <span className="text-muted-foreground font-normal tabular-nums">
                ({buckets[b].length})
              </span>
            </h2>
            {buckets[b].length === 0 ? (
              <p className="text-muted-foreground px-1 py-4 text-center text-xs">Sin tareas</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {buckets[b].map((item) => (
                  <FollowUpItem key={item.id} item={item} formContext={null} />
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
