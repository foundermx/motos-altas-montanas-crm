import "server-only";

import { assertCan } from "@/lib/permissions/can";
import type { TenantContext } from "@/lib/tenant/types";

import { actionLabel, entityTypeLabel, summarizeChanges } from "../action-labels";
import { toCsv } from "../csv";
import type { ActivityFilters } from "../schemas/activity-filters-schema";

import { listActivity } from "./list-activity";

/** ponytail: one capped page instead of streaming cursors; paginate if a tenant ever exceeds it. */
export const ACTIVITY_EXPORT_LIMIT = 5000;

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
 * newest first and capped at `ACTIVITY_EXPORT_LIMIT` rows.
 */
export async function exportActivityCsv(
  ctx: TenantContext,
  filters: ActivityFilters,
): Promise<string> {
  assertCan(ctx, "activity_log:export");

  const { items } = await listActivity(ctx, {
    ...filters,
    page: 1,
    pageSize: ACTIVITY_EXPORT_LIMIT,
  });

  return toCsv([
    HEADERS,
    ...items.map((item) => [
      item.createdAt.toISOString(),
      item.actor?.name ?? "Sistema",
      actionLabel(item.action),
      entityTypeLabel(item.entityType),
      item.entityLabel ?? "",
      item.branchName ?? "",
      summarizeChanges(item.changes)
        .map((c) => `${c.label}: ${c.from} → ${c.to}`)
        .join("; "),
    ]),
  ]);
}
