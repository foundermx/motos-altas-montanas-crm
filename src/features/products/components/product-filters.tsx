"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId } from "react";

import { ExportCsvButton } from "@/components/shared/export-csv-button";
import { SearchInput } from "@/components/shared/search-input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

/** URL-driven filters for /products: text search + "show inactive" toggle. */
export function ProductFilters({
  includeInactive,
  canExport,
}: {
  includeInactive: boolean;
  /** Admin / general manager only (server-derived); shows the CSV export button. */
  canExport: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const switchId = useId();

  function toggleInactive(next: boolean) {
    const sp = new URLSearchParams(searchParams.toString());
    if (next) sp.set("inactive", "1");
    else sp.delete("inactive");
    sp.delete("page");
    const q = sp.toString();
    router.replace(q ? `${pathname}?${q}` : pathname);
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <SearchInput placeholder="Buscar por nombre, marca o modelo…" className="w-full sm:w-72" />
      <div className="flex items-center gap-2">
        <Switch id={switchId} checked={includeInactive} onCheckedChange={toggleInactive} />
        <Label htmlFor={switchId} className="text-muted-foreground font-normal">
          Mostrar inactivos
        </Label>
      </div>
      {canExport ? <ExportCsvButton path="/api/products/export" /> : null}
    </div>
  );
}
