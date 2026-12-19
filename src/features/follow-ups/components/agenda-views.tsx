import { format, isToday } from "date-fns";
import { es } from "date-fns/locale";
import { CalendarCheck } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { UserAvatar } from "@/components/shared/user-avatar";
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
  today: "",
  upcoming: "",
  later: "text-muted-foreground",
};

function NothingToDo() {
  return (
    <EmptyState
      icon={CalendarCheck}
      title="Nada por hacer con estos filtros"
      description="Programa seguimientos desde la ficha de cada prospecto."
    />
  );
}

/** A seller's list: overdue, today and what comes next, each with its heading. */
export function AgendaList({ buckets }: { buckets: Bucketed<FollowUpItemData> }) {
  const shown = AGENDA_BUCKETS.filter((b) => buckets[b].length > 0);
  if (shown.length === 0) return <NothingToDo />;
  return (
    <div className="flex flex-col gap-6">
      {shown.map((b) => (
        <section key={b} className="flex flex-col gap-2">
          <h2 className={cn("px-5 text-lg font-semibold", BUCKET_STYLES[b])}>
            {AGENDA_BUCKET_LABELS[b]}
          </h2>
          <ul className="flex flex-col gap-2">
            {buckets[b].map((item) => (
              <FollowUpItem key={item.id} item={item} showAssignee={false} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Flat list in order (closed follow-ups: their due date says little about urgency). */
export function AgendaFlatList({
  items,
  showAssignee,
}: {
  items: FollowUpItemData[];
  showAssignee: boolean;
}) {
  if (items.length === 0) return <NothingToDo />;
  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => (
        <FollowUpItem key={item.id} item={item} showAssignee={showAssignee} />
      ))}
    </ul>
  );
}

/** A manager's list: one block per seller, whoever has more overdue first. */
export function AgendaByOwner({ items }: { items: FollowUpItemData[] }) {
  if (items.length === 0) return <NothingToDo />;
  const owners = new Map<string, FollowUpItemData[]>();
  for (const item of items) {
    const list = owners.get(item.assignedUserId);
    if (list) list.push(item);
    else owners.set(item.assignedUserId, [item]);
  }
  const overdueOf = (list: FollowUpItemData[]) => list.filter((i) => i.isOverdue).length;
  const groups = [...owners.values()].sort(
    (a, b) =>
      overdueOf(b) - overdueOf(a) ||
      (a[0]?.assignedUserName ?? "").localeCompare(b[0]?.assignedUserName ?? "", "es"),
  );
  return (
    <div className="flex flex-col gap-6">
      {groups.map((list) => {
        const owner = list[0]!;
        const overdue = overdueOf(list);
        return (
          <section
            key={owner.assignedUserId}
            className="flex flex-col gap-2"
            aria-label={owner.assignedUserName}
          >
            <h2 className="flex flex-wrap items-center gap-2 px-5 text-lg font-semibold">
              <UserAvatar
                name={owner.assignedUserName}
                image={owner.assignedUserImage}
                className="size-7"
              />
              {owner.assignedUserName}
              <span className="text-muted-foreground text-base font-normal">
                {list.length === 1 ? "1 seguimiento" : `${list.length} seguimientos`}
                {overdue > 0 ? (
                  <span className="text-destructive">
                    {" "}
                    · {overdue === 1 ? "1 vencido" : `${overdue} vencidos`}
                  </span>
                ) : null}
              </span>
            </h2>
            <ul className="flex flex-col gap-2">
              {list.map((item) => (
                <FollowUpItem key={item.id} item={item} showAssignee={false} />
              ))}
            </ul>
          </section>
        );
      })}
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
                "bg-foreground/4 flex min-h-[320px] flex-col rounded-2xl ring-1 ring-transparent",
                today && "bg-card ring-foreground/25",
              )}
            >
              <div className={cn("px-3 pt-3 pb-1 font-medium capitalize", today && "font-bold")}>
                {format(day.date, "EEE d", { locale: es })}
                <span className="text-muted-foreground ml-1 font-normal tabular-nums">
                  ({day.items.length})
                </span>
              </div>
              <ul className="flex flex-col gap-2 p-2">
                {day.items.map((item) => (
                  <FollowUpItem key={item.id} item={item} compact />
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
            className="bg-foreground/4 rounded-group flex min-h-40 flex-col gap-2 p-2 ring-1 ring-transparent"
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
                  <FollowUpItem key={item.id} item={item} />
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
