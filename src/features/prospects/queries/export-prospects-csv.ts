import "server-only";

import { assertCan } from "@/lib/permissions/can";
import type { TenantContext } from "@/lib/tenant/types";
import { CSV_EXPORT_LIMIT, toCsv } from "@/lib/utils/csv";

import type { ProspectFilters } from "../schemas/prospect-filters-schema";

import { listProspects } from "./list-prospects";

const HEADERS = [
  "Nombre",
  "Teléfono",
  "Correo",
  "Etapa",
  "Responsable",
  "Sucursal",
  "Producto principal",
  "Último contacto",
  "Creado",
] as const;

/**
 * CSV of the prospect list for the given filters (same scope and filtering as `/prospects`),
 * capped at `CSV_EXPORT_LIMIT` rows. Timestamps are ISO for spreadsheet-friendly parsing.
 */
export async function exportProspectsCsv(
  ctx: TenantContext,
  filters: ProspectFilters,
): Promise<string> {
  assertCan(ctx, "prospects:export");

  const { items } = await listProspects(ctx, { ...filters, page: 1, pageSize: CSV_EXPORT_LIMIT });

  return toCsv([
    HEADERS,
    ...items.map((p) => [
      [p.firstName, p.lastName].filter(Boolean).join(" "),
      p.phone ?? "",
      p.email ?? "",
      p.stage.name,
      p.assignedUserName ?? "",
      p.branchName,
      p.primaryProductName ?? "",
      p.lastContactAt?.toISOString() ?? "",
      p.createdAt.toISOString(),
    ]),
  ]);
}
