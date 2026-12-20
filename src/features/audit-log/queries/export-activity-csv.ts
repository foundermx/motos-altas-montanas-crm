import "server-only";

import { assertCan } from "@/lib/permissions/can";
import type { TenantContext } from "@/lib/tenant/types";

import { actionLabel, automaticNote, entityTypeLabel, summarizeChanges } from "../action-labels";
import { CSV_EXPORT_LIMIT, toCsv } from "@/lib/utils/csv";
import type { ActivityFilters } from "../schemas/activity-filters-schema";

import { listActivity } from "./list-activity";

const HEADERS = [
  "Fecha",
  "Usuario",
  "Acción",
  "Entidad",
  "Registro",
  "Sucursal",
  "Cambios",
] as const;

/**
 * CSV of the activity log for the given filters (same scope and filtering as the page),
 * newest first and capped at `CSV_EXPORT_LIMIT` rows.
 */
export async function exportActivityCsv(
  ctx: TenantContext,
  filters: ActivityFilters,
): Promise<string> {
  assertCan(ctx, "activity_log:export");

  const { items } = await listActivity(ctx, {
    ...filters,
    page: 1,
    pageSize: CSV_EXPORT_LIMIT,
  });

  return toCsv([
    HEADERS,
    ...items.map((item) => [
      item.createdAt.toISOString(),
      item.actor?.name ?? "Sistema",
      automaticNote(item.metadata)
        ? `${actionLabel(item.action)} (${automaticNote(item.metadata)})`
        : actionLabel(item.action),
      entityTypeLabel(item.entityType),
      item.entityLabel ?? "",
      item.branchName ?? "",
      summarizeChanges(item.changes)
        .map((c) => `${c.label}: ${c.from} → ${c.to}`)
        .join("; "),
    ]),
  ]);
}
