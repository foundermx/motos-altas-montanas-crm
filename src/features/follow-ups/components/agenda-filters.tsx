"use client";

import { addWeeks, format } from "date-fns";
import { es } from "date-fns/locale";
import { CalendarDays, ChevronLeft, ChevronRight, KanbanSquare, LayoutList } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";

import { useRouter } from "@/components/layout/navigation-progress";
import { OptionSelect, type SelectOption } from "@/components/shared/option-select";
import { ExportCsvButton } from "@/components/shared/export-csv-button";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const STATUS_OPTIONS: SelectOption[] = [
  { value: "pending", label: "Pendientes" },
  { value: "overdue", label: "Vencidos" },
  { value: "completed", label: "Completados" },
  { value: "cancelled", label: "Cancelados" },
  { value: "all", label: "Todos" },
];

type Props = {
  view: "list" | "board" | "week";
  status: string;
  assignedUserId: string | null;
  /** Empty for sellers (filter hidden). */
  users: SelectOption[];
  /** Monday of the displayed week (week view). */
  weekStart: Date;
  /** Admin / general manager only (server-derived); shows the CSV export button. */
  canExport: boolean;
};

export function AgendaFilters({
  view,
  status,
  assignedUserId,
  users,
  weekStart,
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

  const weekLabel = `${format(weekStart, "d MMM", { locale: es })} – ${format(addWeeks(weekStart, 1), "d MMM yyyy", { locale: es })}`;

  return (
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
            onClick={() => setParams({ date: format(addWeeks(weekStart, -1), "yyyy-MM-dd") })}
          >
            <ChevronLeft />
          </Button>
          <span className="min-w-[180px] text-center tabular-nums">{weekLabel}</span>
          <Button
            variant="outline"
            size="icon-sm"
            className="size-10 border-transparent"
            aria-label="Semana siguiente"
            onClick={() => setParams({ date: format(addWeeks(weekStart, 1), "yyyy-MM-dd") })}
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
          value={status}
          onChange={(v) => setParams({ status: v === "pending" ? null : v })}
          options={STATUS_OPTIONS}
          className="w-[170px]"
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
  );
}
