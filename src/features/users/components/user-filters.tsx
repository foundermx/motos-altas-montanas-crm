"use client";

import { usePathname, useSearchParams } from "next/navigation";

import { useRouter } from "@/components/layout/navigation-progress";
import { ExportCsvButton } from "@/components/shared/export-csv-button";
import { SearchInput } from "@/components/shared/search-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { BranchOption } from "@/features/branches/queries/get-branches";
import { ROLE_LABELS, type Role } from "@/lib/permissions/roles";

import type { UserFilters } from "../schemas/user-schema";

const ALL = "all";

type Props = {
  filters: UserFilters;
  /** Branches in the actor's scope. The select is hidden when there is a single option. */
  branches: BranchOption[];
  /** Admin / general manager only (server-derived); shows the CSV export button. */
  canExport: boolean;
  /** Roles that can appear in the actor's scope (server-derived). */
  roles: Role[];
};

/** URL-driven filters (server-side filtering). Changing a filter resets the page. */
export function UserFiltersBar({ filters, branches, canExport, roles }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function setParam(key: string, value: string | null) {
    const sp = new URLSearchParams(searchParams.toString());
    if (!value || value === ALL) sp.delete(key);
    else sp.set(key, value);
    sp.delete("page");
    const q = sp.toString();
    router.replace(q ? `${pathname}?${q}` : pathname);
  }

  return (
    <div className="filter-rail flex flex-wrap items-center">
      <Select value={filters.role ?? ALL} onValueChange={(v) => setParam("role", v)}>
        <SelectTrigger className="w-full sm:w-52" aria-label="Rol">
          <SelectValue placeholder="Rol" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Todos los roles</SelectItem>
          {roles.map((r) => (
            <SelectItem key={r} value={r}>
              {ROLE_LABELS[r]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {branches.length > 1 ? (
        <Select value={filters.branchId ?? ALL} onValueChange={(v) => setParam("branchId", v)}>
          <SelectTrigger className="w-full sm:w-56" aria-label="Sucursal">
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
      <Select
        value={filters.status}
        onValueChange={(v) => setParam("status", v === "active" ? null : v)}
      >
        <SelectTrigger className="w-full sm:w-40" aria-label="Estado">
          <SelectValue placeholder="Estado" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="active">Activos</SelectItem>
          <SelectItem value="inactive">Inactivos</SelectItem>
          <SelectItem value={ALL}>Todos</SelectItem>
        </SelectContent>
      </Select>
      <SearchInput placeholder="Buscar por nombre o correo…" className="w-full sm:w-72" />
      {canExport ? <ExportCsvButton path="/api/users/export" /> : null}
    </div>
  );
}
