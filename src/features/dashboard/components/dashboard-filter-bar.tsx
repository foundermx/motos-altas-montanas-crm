"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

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
        "flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end",
        pending && "opacity-70",
      )}
      aria-busy={pending}
    >
      <div className="flex flex-col gap-1.5">
        <Label className="text-muted-foreground text-xs">Periodo</Label>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          value={props.period}
          onValueChange={setPeriod}
          aria-label="Periodo"
        >
          {PERIODS.map((p) => (
            <ToggleGroupItem key={p.value} value={p.value} className="px-3">
              {p.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      {props.period === "custom" ? (
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-end">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="dash-from" className="text-muted-foreground text-xs">
              Desde
            </Label>
            <Input
              id="dash-from"
              type="date"
              value={props.from}
              max={props.to || undefined}
              onChange={(e) => update({ from: e.target.value || null })}
              className="h-7 w-full text-xs sm:w-36"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="dash-to" className="text-muted-foreground text-xs">
              Hasta
            </Label>
            <Input
              id="dash-to"
              type="date"
              value={props.to}
              min={props.from || undefined}
              onChange={(e) => update({ to: e.target.value || null })}
              className="h-7 w-full text-xs sm:w-36"
            />
          </div>
        </div>
      ) : null}

      {props.showBranch ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="dash-branch" className="text-muted-foreground text-xs">
            Sucursal
          </Label>
          <NativeSelect
            id="dash-branch"
            size="sm"
            className="w-full sm:w-44"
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
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="dash-user" className="text-muted-foreground text-xs">
            Vendedor
          </Label>
          <NativeSelect
            id="dash-user"
            size="sm"
            className="w-full sm:w-44"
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
