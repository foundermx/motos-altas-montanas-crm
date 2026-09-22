import "server-only";

import type { FollowUpStatus } from "@/db/schema/follow-ups";
import { getBranchOptions } from "@/features/branches/queries/get-branches";
import { assertCan } from "@/lib/permissions/can";
import type { TenantContext } from "@/lib/tenant/types";
import { toCsv } from "@/lib/utils/csv";

import type { AgendaFilters } from "../schemas/follow-up-schema";

import { listAgenda } from "./list-agenda";

const HEADERS = [
  "Vence",
  "Prospecto",
  "Estado",
  "Tipo",
  "Responsable",
  "Sucursal",
  "Notas",
] as const;

const STATUS_LABEL: Record<FollowUpStatus, string> = {
  pending: "Pendiente",
  completed: "Completado",
  cancelled: "Cancelado",
};

/**
 * CSV of the follow-up agenda for the given filters (same scope as `/follow-ups`). The agenda
 * query already caps its result, so no extra limit is applied here. Branch names come from
 * `getBranchOptions` (scoped) because `AgendaItem` only carries `branchId`.
 */
export async function exportFollowUpsCsv(
  ctx: TenantContext,
  filters: AgendaFilters,
): Promise<string> {
  assertCan(ctx, "follow_ups:export");

  const [{ items }, branches] = await Promise.all([
    listAgenda(ctx, filters),
    getBranchOptions(ctx),
  ]);
  const branchName = new Map(branches.map((b) => [b.id, b.name]));

  return toCsv([
    HEADERS,
    ...items.map((f) => [
      f.dueAt.toISOString(),
      f.prospectName,
      STATUS_LABEL[f.status],
      f.typeLabel ?? "",
      f.assignedUserName,
      branchName.get(f.branchId) ?? "",
      f.notes ?? "",
    ]),
  ]);
}
