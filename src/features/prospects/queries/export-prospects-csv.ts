import "server-only";

import { assertCan } from "@/lib/permissions/can";
import type { TenantContext } from "@/lib/tenant/types";
import { CSV_EXPORT_LIMIT, toCsv } from "@/lib/utils/csv";

import { resolveTemperatureLabels } from "../prospect-labels";
import type { ProspectFilters } from "../schemas/prospect-filters-schema";

import { listProspects } from "./list-prospects";

const HEADERS = [
  "Folio",
  "Nombre",
  "Teléfono",
  "Correo",
  "Temperatura",
  "Etapa",
  "Responsable",
  "Sucursal",
  "Moto de interés",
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

  const temperatures = resolveTemperatureLabels(ctx.tenant.settings.temperatureLabels);
  const { items } = await listProspects(ctx, { ...filters, page: 1, pageSize: CSV_EXPORT_LIMIT });

  return toCsv([
    HEADERS,
    ...items.map((p) => [
      String(p.folio),
      [p.firstName, p.lastName].filter(Boolean).join(" "),
      p.phone ?? "",
      p.email ?? "",
      temperatures[p.temperature].label,
      p.stage.name,
      p.assignedUserName ?? "",
      p.branchName,
      p.primaryProductName ?? "",
      p.lastContactAt?.toISOString() ?? "",
      p.createdAt.toISOString(),
    ]),
  ]);
}
