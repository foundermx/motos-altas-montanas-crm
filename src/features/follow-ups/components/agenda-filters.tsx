"use client";

import { CalendarDays, ChevronLeft, ChevronRight, KanbanSquare, LayoutList } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";

import { useRouter } from "@/components/layout/navigation-progress";
import { OptionSelect, type SelectOption } from "@/components/shared/option-select";
import { ExportCsvButton } from "@/components/shared/export-csv-button";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

import {
  AGENDA_BUCKET_LABELS,
  AGENDA_BUCKETS,
  type AgendaBucket,
} from "../services/bucket-follow-ups";

const CLOSED_OPTIONS: SelectOption[] = [
  { value: "completed", label: "Completados" },
  { value: "cancelled", label: "Cancelados" },
  { value: "all", label: "Todos los estados" },
];

type Props = {
  view: "list" | "board" | "week";
  status: string;
  assignedUserId: string | null;
  /** Empty for sellers (filter hidden). */
  users: SelectOption[];
  /** Pending per bucket: the numbers inside the tabs. */
  counts: Record<AgendaBucket, number>;
  /** Week view, resolved on the server in the business time zone. */
  week: { label: string; previous: string; next: string };
  /** Admin / general manager only (server-derived); shows the CSV export button. */
  canExport: boolean;
};

export function AgendaFilters({
  view,
  status,
  assignedUserId,
  users,
  counts,
  week,
  canExport,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function setParams(updates: Record<string, string | null>) {
    const sp = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v === null || v === "") sp.delete(k);
      else sp.set(k, v);
    }
    const q = sp.toString();
    router.replace(q ? `${pathname}?${q}` : pathname);
  }

  const tabs = [
    {
      value: "pending",
      label: "Pendientes",
      count: AGENDA_BUCKETS.reduce((n, b) => n + counts[b], 0),
    },
    ...AGENDA_BUCKETS.map((b) => ({ value: b, label: AGENDA_BUCKET_LABELS[b], count: counts[b] })),
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup
          type="single"
          variant="pill"
          spacing={1}
          className="[&_[data-slot=toggle-group-item]]:h-10 [&_[data-slot=toggle-group-item]]:px-5 [&_[data-slot=toggle-group-item]]:text-base"
          value={view}
          onValueChange={(v) => v && setParams({ view: v === "list" ? null : v })}
          aria-label="Vista"
        >
          <ToggleGroupItem value="list" aria-label="Lista">
            <LayoutList />
            <span className="hidden sm:inline">Lista</span>
          </ToggleGroupItem>
          <ToggleGroupItem value="board" aria-label="Tablero">
            <KanbanSquare />
            <span className="hidden sm:inline">Tablero</span>
          </ToggleGroupItem>
          <ToggleGroupItem value="week" aria-label="Semana">
            <CalendarDays />
            <span className="hidden sm:inline">Semana</span>
          </ToggleGroupItem>
        </ToggleGroup>

        {view === "week" ? (
          <div className="filter-rail flex items-center">
            <Button
              variant="outline"
              size="icon-sm"
              className="size-10 border-transparent"
              aria-label="Semana anterior"
              onClick={() => setParams({ date: week.previous })}
            >
              <ChevronLeft />
            </Button>
            <span className="min-w-[8rem] text-center tabular-nums">{week.label}</span>
            <Button
              variant="outline"
              size="icon-sm"
              className="size-10 border-transparent"
              aria-label="Semana siguiente"
              onClick={() => setParams({ date: week.next })}
            >
              <ChevronRight />
            </Button>
            <Button variant="ghost" className="h-10" onClick={() => setParams({ date: null })}>
              Hoy
            </Button>
          </div>
        ) : null}

        <div className="filter-rail flex flex-wrap items-center">
          <OptionSelect
            ariaLabel="Estado"
            value={CLOSED_OPTIONS.some((o) => o.value === status) ? status : ""}
            onChange={(v) => setParams({ status: v || null })}
            options={CLOSED_OPTIONS}
            emptyLabel="Solo pendientes"
            className="w-[190px]"
          />
          {users.length > 0 ? (
            <OptionSelect
              ariaLabel="Responsable"
              value={assignedUserId ?? ""}
              onChange={(v) => setParams({ assignedUserId: v || null })}
              options={users}
              emptyLabel="Todos los responsables"
              className="w-[250px]"
            />
          ) : null}
        </div>
        {canExport ? <ExportCsvButton path="/api/follow-ups/export" /> : null}
      </div>
      {/* The board and the week already lay out every bucket. */}
      {view === "list" ? (
        <div
          role="group"
          aria-label="Pendientes por fecha"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0"
        >
          {tabs.map((t) => {
            const active = t.value === status;
            return (
              <button
                key={t.value}
                type="button"
                aria-pressed={active}
                onClick={() => setParams({ status: t.value === "pending" ? null : t.value })}
                className={cn(
                  "flex h-11 shrink-0 items-center gap-2 rounded-full border px-4 md:h-10",
                  active
                    ? "border-foreground bg-foreground text-background font-medium"
                    : "bg-card hover:bg-accent/40",
                )}
              >
                {t.label}
                <span
                  className={cn(
                    "tabular-nums",
                    t.value === "overdue" && t.count > 0 && !active
                      ? "text-destructive font-semibold"
                      : "opacity-70",
                  )}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
