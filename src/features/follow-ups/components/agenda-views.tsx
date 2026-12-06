import { format, isToday } from "date-fns";
import { es } from "date-fns/locale";
import {
  AlarmClock,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarRange,
} from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { StatCard, type StatTone } from "@/components/shared/stat-card";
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
  today: "text-(--primary-text)",
  upcoming: "",
  later: "text-muted-foreground",
};

const BUCKET_TONES: Record<AgendaBucket, StatTone> = {
  overdue: "red",
  today: "orange",
  upcoming: "blue",
  later: "lilac",
};

const BUCKET_ICONS = {
  overdue: AlarmClock,
  today: CalendarClock,
  upcoming: CalendarDays,
  later: CalendarRange,
} satisfies Record<AgendaBucket, unknown>;

function BucketIcon({ bucket }: { bucket: AgendaBucket }) {
  const Icon = BUCKET_ICONS[bucket];
  return <Icon />;
}

export function AgendaSummary({ counts }: { counts: Record<AgendaBucket, number> }) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {AGENDA_BUCKETS.map((b) => (
        <StatCard
          key={b}
          label={AGENDA_BUCKET_LABELS[b]}
          value={counts[b]}
          icon={<BucketIcon bucket={b} />}
          tone={BUCKET_TONES[b]}
        />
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
      <ul className="flex flex-col gap-2.5">
        {all.map((item) => (
          <FollowUpItem key={item.id} item={item} formContext={null} />
        ))}
      </ul>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      {AGENDA_BUCKETS.filter((b) => buckets[b].length > 0).map((b) => (
        <section key={b} className="flex flex-col gap-2.5">
          <h2 className={cn("px-5 text-xl font-semibold", BUCKET_STYLES[b])}>
            {AGENDA_BUCKET_LABELS[b]}{" "}
            <span className="text-muted-foreground font-normal tabular-nums">
              ({buckets[b].length})
            </span>
          </h2>
          <ul className="flex flex-col gap-2.5">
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
      <div className="grid min-w-[1120px] grid-cols-7 gap-2">
        {days.map((day) => {
          const today = isToday(day.date);
          return (
            <div
              key={day.date.toISOString()}
              className={cn(
                "bg-card/45 ring-card/70 flex min-h-[320px] flex-col rounded-2xl ring-1",
                today && "bg-card ring-primary/40",
              )}
            >
              <div
                className={cn(
                  "px-3 pt-3 pb-1 font-medium capitalize",
                  today && "text-(--primary-text)",
                )}
              >
                {format(day.date, "EEE d", { locale: es })}
                <span className="text-muted-foreground ml-1 font-normal tabular-nums">
                  ({day.items.length})
                </span>
              </div>
              <ul className="flex flex-col gap-2 p-2">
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
      <div className="grid min-w-[1100px] grid-cols-4 gap-4">
        {AGENDA_BUCKETS.map((b) => (
          <section
            key={b}
            className="bg-card/45 ring-card/70 rounded-group flex min-h-40 flex-col gap-2 p-2 ring-1"
            aria-label={AGENDA_BUCKET_LABELS[b]}
          >
            <h2 className={cn("px-2 pt-1 text-lg font-semibold", BUCKET_STYLES[b])}>
              {AGENDA_BUCKET_LABELS[b]}{" "}
              <span className="text-muted-foreground font-normal tabular-nums">
                ({buckets[b].length})
              </span>
            </h2>
            {buckets[b].length === 0 ? (
              <p className="text-muted-foreground px-2 py-6 text-center text-sm">Sin tareas</p>
            ) : (
              <ul className="flex flex-col gap-2.5">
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
