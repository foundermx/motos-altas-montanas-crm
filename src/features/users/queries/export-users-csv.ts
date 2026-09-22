import "server-only";

import { assertCan } from "@/lib/permissions/can";
import { ROLE_LABELS } from "@/lib/permissions/roles";
import type { TenantContext } from "@/lib/tenant/types";
import { CSV_EXPORT_LIMIT, toCsv } from "@/lib/utils/csv";

import type { UserFilters } from "../schemas/user-schema";

import { listUsers } from "./list-users";

const HEADERS = [
  "Nombre",
  "Correo",
  "Rol",
  "Sucursal",
  "Estado",
  "Prospectos asignados",
  "Creado",
] as const;

/** CSV of the user list for the given filters (same scope as `/users`), capped at `CSV_EXPORT_LIMIT`. */
export async function exportUsersCsv(ctx: TenantContext, filters: UserFilters): Promise<string> {
  assertCan(ctx, "users:export");

  const { items } = await listUsers(ctx, { ...filters, page: 1, pageSize: CSV_EXPORT_LIMIT });

  return toCsv([
    HEADERS,
    ...items.map((u) => [
      u.name,
      u.email,
      ROLE_LABELS[u.role],
      u.branchName ?? "",
      u.isActive ? "Activo" : "Inactivo",
      String(u.assignedProspectCount),
      u.createdAt.toISOString(),
    ]),
  ]);
}
