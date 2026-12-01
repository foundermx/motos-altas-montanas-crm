"use client";

import { X } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";

import { useRouter } from "@/components/layout/navigation-progress";
import { SearchInput } from "@/components/shared/search-input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const ALL = "all";

export type FilterOption = { id: string; name: string };

type Props = {
  /** Only passed for tenant-wide roles; branch-scoped roles have no branch choice. */
  branches?: FilterOption[];
  /** Sellers the actor may filter by (already scoped by the server). */
  sellers?: FilterOption[];
};

/** URL-driven filter bar: search + branch + seller. The server re-queries on every change. */
export function PipelineFilters({ branches = [], sellers = [] }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const branchId = searchParams.get("branchId") ?? ALL;
  const assignedUserId = searchParams.get("assignedUserId") ?? ALL;
  const hasFilters = Boolean(
    searchParams.get("q") || searchParams.get("branchId") || searchParams.get("assignedUserId"),
  );

  function setParam(key: string, value: string) {
    const sp = new URLSearchParams(searchParams.toString());
    if (value === ALL) sp.delete(key);
    else sp.set(key, value);
    const q = sp.toString();
    router.replace(q ? `${pathname}?${q}` : pathname);
  }

  return (
    <div className="filter-rail flex w-fit max-w-full flex-wrap items-center max-sm:w-full">
      <SearchInput placeholder="Buscar por nombre o teléfono…" className="w-full sm:w-64 xl:w-80" />
      {branches.length > 0 ? (
        <Select value={branchId} onValueChange={(v) => setParam("branchId", v)}>
          <SelectTrigger
            className="w-[calc(50%-0.1875rem)] max-sm:text-[0.8125rem] max-sm:tracking-tight sm:w-48 xl:w-56"
            aria-label="Sucursal"
          >
            <SelectValue placeholder="Sucursal" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todas las sucursales</SelectItem>
            {branches.map((b) => (
              <SelectItem key={b.id} value={b.id}>
                {b.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      {sellers.length > 1 ? (
        <Select value={assignedUserId} onValueChange={(v) => setParam("assignedUserId", v)}>
          <SelectTrigger
            className="w-[calc(50%-0.1875rem)] max-sm:text-[0.8125rem] max-sm:tracking-tight sm:w-48 xl:w-56"
            aria-label="Vendedor"
          >
            <SelectValue placeholder="Vendedor" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todos los vendedores</SelectItem>
            {sellers.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      {hasFilters ? (
        <Button variant="ghost" className="h-10" onClick={() => router.replace(pathname)}>
          <X data-icon="inline-start" />
          Limpiar
        </Button>
      ) : null}
    </div>
  );
}
