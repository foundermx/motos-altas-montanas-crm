"use client";

import { CalendarDays } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useTransition } from "react";

import { useRouter } from "@/components/layout/navigation-progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { PeriodPreset } from "@/lib/validation/common";
import { cn } from "@/lib/utils";

const PERIODS: { value: PeriodPreset; label: string }[] = [
  { value: "today", label: "Hoy" },
  { value: "week", label: "Semana" },
  { value: "month", label: "Mes" },
  { value: "custom", label: "Rango" },
];

/** Translucent rail holding a filter's label and control, matching the period pills. */
const RAIL = "bg-foreground/4 ring-transparent rounded-rail flex items-center gap-2 p-1.5 pl-5 ring-1";
/** Select or date field as the rail's white pill. */
const PILL_CONTROL =
  "[&_select]:h-10 [&_select]:rounded-full [&_select]:[corner-shape:round] [&_select]:border-transparent [&_select]:pl-4 [&_select]:text-base";

export type FilterOption = { id: string; name: string };

type Props = {
  period: PeriodPreset;
  /** `yyyy-MM-dd` or empty. */
  from: string;
  to: string;
  branchId: string | null;
  assignedUserId: string | null;
  branchOptions: FilterOption[];
  userOptions: FilterOption[];
  /** Derived server-side from scope; hidden controls are also ignored by the server. */
  showBranch: boolean;
  showUser: boolean;
};

/** Dashboard filters live in the URL so the server renders every number (shareable + back/forward). */
export function DashboardFilterBar(props: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  function update(patch: Record<string, string | null>) {
    const sp = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) sp.set(k, v);
      else sp.delete(k);
    }
    const q = sp.toString();
    startTransition(() => router.replace(q ? `${pathname}?${q}` : pathname));
  }

  function setPeriod(value: string) {
    if (!value) return; // Radix emits "" when re-clicking the active item; keep the selection.
    if (value === "custom") update({ period: value });
    else update({ period: value, from: null, to: null });
  }

  return (
    <div
      className={cn(
        "flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center",
        pending && "opacity-70",
      )}
      aria-busy={pending}
    >
      <ToggleGroup
        type="single"
        variant="pill"
        spacing={1}
        value={props.period}
        onValueChange={setPeriod}
        aria-label="Periodo"
      >
        {PERIODS.map((p) => (
          <ToggleGroupItem key={p.value} value={p.value} className="h-10 px-3 text-base sm:px-5">
            {p.value === "custom" ? <CalendarDays className="size-5" aria-hidden /> : null}
            {p.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      {props.period === "custom" ? (
        <>
          <div className={RAIL}>
            <Label htmlFor="dash-from" className="shrink-0 text-base font-normal">
              Desde
            </Label>
            <Input
              id="dash-from"
              type="date"
              value={props.from}
              max={props.to || undefined}
              onChange={(e) => update({ from: e.target.value || null })}
              className="h-10 w-full rounded-full border-transparent text-base sm:w-44"
            />
          </div>
          <div className={RAIL}>
            <Label htmlFor="dash-to" className="shrink-0 text-base font-normal">
              Hasta
            </Label>
            <Input
              id="dash-to"
              type="date"
              value={props.to}
              min={props.from || undefined}
              onChange={(e) => update({ to: e.target.value || null })}
              className="h-10 w-full rounded-full border-transparent text-base sm:w-44"
            />
          </div>
        </>
      ) : null}

      {props.showBranch ? (
        <div className={RAIL}>
          <Label htmlFor="dash-branch" className="shrink-0 text-base font-normal">
            Sucursal
          </Label>
          <NativeSelect
            id="dash-branch"
            className={cn("w-full sm:w-52", PILL_CONTROL)}
            value={props.branchId ?? ""}
            onChange={(e) => update({ branchId: e.target.value || null })}
          >
            <NativeSelectOption value="">Todas las sucursales</NativeSelectOption>
            {props.branchOptions.map((b) => (
              <NativeSelectOption key={b.id} value={b.id}>
                {b.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      ) : null}

      {props.showUser ? (
        <div className={RAIL}>
          <Label htmlFor="dash-user" className="shrink-0 text-base font-normal">
            Vendedor
          </Label>
          <NativeSelect
            id="dash-user"
            className={cn("w-full sm:w-52", PILL_CONTROL)}
            value={props.assignedUserId ?? ""}
            onChange={(e) => update({ assignedUserId: e.target.value || null })}
          >
            <NativeSelectOption value="">Todos</NativeSelectOption>
            {props.userOptions.map((u) => (
              <NativeSelectOption key={u.id} value={u.id}>
                {u.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      ) : null}
    </div>
  );
}
