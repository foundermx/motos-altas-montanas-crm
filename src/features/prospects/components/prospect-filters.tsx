"use client";

import { X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { OptionSelect, type SelectOption } from "@/components/shared/option-select";

import { TEMPERATURES } from "../prospect-labels";
import { useTemperatureLabels } from "./temperature-labels-provider";
import { SearchInput } from "@/components/shared/search-input";
import { ExportCsvButton } from "@/components/shared/export-csv-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const PERIOD_OPTIONS: SelectOption[] = [
  { value: "today", label: "Hoy" },
  { value: "week", label: "Esta semana" },
  { value: "month", label: "Este mes" },
  { value: "custom", label: "Personalizado" },
];

type Props = {
  /** Branch options for tenant-wide roles; `null` hides the select (branch-scoped roles). */
  branches: SelectOption[] | null;
  /** Fixed branch label shown as text for branch-scoped roles. */
  branchLabel?: string | null;
  /** Seller options within scope; `null` hides the select (sellers). */
  sellers: SelectOption[] | null;
  stages: SelectOption[];
  products: SelectOption[];
  /** Admin / general manager only (server-derived); shows the CSV export button. */
  canExport: boolean;
};

/**
 * Filters bar for /prospects. Every control writes to the URL so filtering stays server-side
 * (and shareable). Changing any filter resets the page.
 */
export function ProspectFilters({
  branches,
  branchLabel,
  sellers,
  stages,
  products,
  canExport,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const temperatureLabels = useTemperatureLabels();
  const temperatureOptions: SelectOption[] = TEMPERATURES.map((t) => ({
    value: t,
    label: temperatureLabels[t].label,
    color: temperatureLabels[t].color,
  }));

  const get = (key: string) => searchParams.get(key) ?? "";
  const period = get("period");
  const showCustom = period === "custom" || (!period && (get("from") || get("to")));

  function setParams(updates: Record<string, string | null>) {
    const sp = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v === null || v === "") sp.delete(k);
      else sp.set(k, v);
    }
    sp.delete("page");
    const q = sp.toString();
    router.replace(q ? `${pathname}?${q}` : pathname);
  }

  function onPeriodChange(next: string) {
    if (next === "custom") setParams({ period: next });
    else setParams({ period: next, from: null, to: null });
  }

  const hasFilters = [
    "q",
    "branchId",
    "assignedUserId",
    "stageId",
    "productId",
    "temperature",
    "period",
    "from",
    "to",
  ].some((k) => searchParams.has(k));

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <SearchInput placeholder="Buscar folio, nombre, teléfono o correo" className="col-span-2" />
        {branches ? (
          <OptionSelect
            ariaLabel="Sucursal"
            value={get("branchId")}
            onChange={(v) => setParams({ branchId: v })}
            options={branches}
            emptyLabel="Todas las sucursales"
            placeholder="Sucursal"
          />
        ) : branchLabel ? (
          <div className="text-muted-foreground flex h-8 items-center truncate rounded-lg border border-dashed px-2.5 text-sm">
            {branchLabel}
          </div>
        ) : null}
        {sellers ? (
          <OptionSelect
            ariaLabel="Vendedor"
            value={get("assignedUserId")}
            onChange={(v) => setParams({ assignedUserId: v })}
            options={sellers}
            emptyLabel="Todos los vendedores"
            placeholder="Vendedor"
          />
        ) : null}
        <OptionSelect
          ariaLabel="Etapa"
          value={get("stageId")}
          onChange={(v) => setParams({ stageId: v })}
          options={stages}
          emptyLabel="Todas las etapas"
          placeholder="Etapa"
        />
        <OptionSelect
          ariaLabel="Moto"
          value={get("productId")}
          onChange={(v) => setParams({ productId: v })}
          options={products}
          emptyLabel="Todas las motos"
          placeholder="Moto"
        />
        <OptionSelect
          ariaLabel="Temperatura"
          value={get("temperature")}
          onChange={(v) => setParams({ temperature: v })}
          options={temperatureOptions}
          emptyLabel="Todas las temperaturas"
          placeholder="Temperatura"
        />
        <OptionSelect
          ariaLabel="Periodo de creación"
          value={period}
          onChange={onPeriodChange}
          options={PERIOD_OPTIONS}
          emptyLabel="Cualquier fecha"
          placeholder="Periodo"
        />
        {showCustom ? (
          <div className="col-span-2 flex items-center gap-2 sm:col-span-3 lg:col-span-2">
            <Input
              type="date"
              aria-label="Desde"
              value={get("from")}
              onChange={(e) => setParams({ period: "custom", from: e.target.value })}
            />
            <span className="text-muted-foreground text-xs">a</span>
            <Input
              type="date"
              aria-label="Hasta"
              value={get("to")}
              onChange={(e) => setParams({ period: "custom", to: e.target.value })}
            />
          </div>
        ) : null}
        {hasFilters ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="justify-self-start"
            onClick={() => router.replace(pathname)}
          >
            <X />
            Limpiar filtros
          </Button>
        ) : null}
        {canExport ? <ExportCsvButton path="/api/prospects/export" /> : null}
      </div>
    </div>
  );
}
