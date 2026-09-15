import "server-only";

import { and, eq } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { prospects, type Prospect } from "@/db/schema/prospects";
import { recordActivity } from "@/lib/audit/record-activity";
import { AppError } from "@/lib/errors/app-error";
import type { TenantContext } from "@/lib/tenant/types";
import { fullName } from "@/lib/utils/format";
import { getStageOrThrow, type StageOption } from "@/features/catalogs/queries/get-catalog-options";

/**
 * Single implementation of a pipeline stage transition (used by the prospect detail, the
 * Kanban and any future automation). Handles `stageChangedAt`, `convertedAt` and the audit entry.
 * Caller must have loaded `prospect` through `getProspectOrThrow` (scope enforced) and run inside `tx`.
 */
export async function applyStageChange(
  tx: DbExecutor,
  ctx: TenantContext,
  prospect: Prospect,
  toStage: StageOption,
  opts: { fromStage?: StageOption | null; note?: string | null } = {},
): Promise<{ changed: boolean; convertedAt: Date | null }> {
  if (!toStage.isActive) throw AppError.businessRule("La etapa seleccionada está inactiva");
  if (prospect.stageId === toStage.id) return { changed: false, convertedAt: prospect.convertedAt };

  const fromStage = opts.fromStage ?? (await getStageOrThrow(ctx, prospect.stageId));
  const now = new Date();
  const convertedAt = toStage.category === "converted" ? (prospect.convertedAt ?? now) : null;

  await tx
    .update(prospects)
    .set({ stageId: toStage.id, stageChangedAt: now, convertedAt })
    .where(and(eq(prospects.id, prospect.id), eq(prospects.tenantId, ctx.tenantId)));

  await recordActivity(tx, {
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: "prospect.stage_changed",
    entityType: "prospect",
    entityId: prospect.id,
    entityLabel: fullName(prospect.firstName, prospect.lastName),
    branchId: prospect.branchId,
    changes: { stage: { from: fromStage.name, to: toStage.name } },
    metadata: {
      fromStageId: fromStage.id,
      toStageId: toStage.id,
      toCategory: toStage.category,
      ...(opts.note ? { note: opts.note } : {}),
    },
  });

  return { changed: true, convertedAt };
}
