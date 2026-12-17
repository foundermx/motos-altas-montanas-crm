import "server-only";

import { and, count, eq, isNull, sql } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { followUps } from "@/db/schema/follow-ups";
import { interactions } from "@/db/schema/interactions";
import { prospects, type Prospect } from "@/db/schema/prospects";
import { recordActivity } from "@/lib/audit/record-activity";
import { AppError } from "@/lib/errors/app-error";
import { can } from "@/lib/permissions/can";
import type { TenantContext } from "@/lib/tenant/types";
import { fullName } from "@/lib/utils/format";
import { getStageOrThrow, type StageOption } from "@/features/catalogs/queries/get-catalog-options";

import { assertCanCancel, CANCELLED_CATEGORY, isCancellation } from "./cancel-rules";
import {
  CONVERTED_CATEGORY,
  isConversion,
  isReopening,
  REOPEN_FORBIDDEN_MESSAGE,
  stageConversionBlocker,
} from "./convert-rules";
import {
  leavesNewWithoutHistory,
  NEEDS_INTERACTION_MESSAGE,
  NEW_CATEGORY,
} from "./stage-history-rules";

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
  opts: { fromStage?: StageOption | null; note?: string | null; lostReason?: string | null } = {},
): Promise<{ changed: boolean; convertedAt: Date | null }> {
  if (!toStage.isActive) throw AppError.businessRule("La etapa seleccionada está inactiva");
  if (prospect.stageId === toStage.id) return { changed: false, convertedAt: prospect.convertedAt };

  const fromStage = opts.fromStage ?? (await getStageOrThrow(ctx, prospect.stageId));
  // A sale needs its down payment, forma de pago and seller, and only managers may undo one.
  if (isConversion(fromStage.category, toStage.category)) {
    const blocker = stageConversionBlocker(prospect);
    if (blocker) throw AppError.businessRule(blocker);
  }
  if (
    isReopening(fromStage.category, toStage.category) &&
    !can(ctx, "prospects:reopen_converted")
  ) {
    throw AppError.forbidden(REOPEN_FORBIDDEN_MESSAGE);
  }
  if (fromStage.category === NEW_CATEGORY && toStage.category !== NEW_CATEGORY) {
    const [logged] = await tx
      .select({ total: count() })
      .from(interactions)
      .where(
        and(
          eq(interactions.tenantId, ctx.tenantId),
          eq(interactions.prospectId, prospect.id),
          isNull(interactions.deletedAt),
        ),
      );
    if (leavesNewWithoutHistory(fromStage.category, toStage.category, logged?.total ?? 0)) {
      throw AppError.businessRule(NEEDS_INTERACTION_MESSAGE);
    }
  }
  const now = new Date();
  const convertedAt =
    toStage.category === CONVERTED_CATEGORY ? (prospect.convertedAt ?? now) : null;
  // Cancelling requires its seller or a manager + a written reason; leaving the cancelled
  // category clears it (the reason stays in the audit trail).
  const cancelling = isCancellation(fromStage.category, toStage.category);
  const lostReason = cancelling ? assertCanCancel(ctx, prospect, opts.lostReason) : null;
  const lost =
    toStage.category === CANCELLED_CATEGORY
      ? cancelling
        ? { lostReason, lostAt: now }
        : {}
      : { lostReason: null, lostAt: null };

  await tx
    .update(prospects)
    .set({ stageId: toStage.id, stageChangedAt: now, convertedAt, ...lost })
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
      ...(lostReason ? { lostReason } : {}),
    },
  });

  // A sale or a lost lead closes its agenda: pending follow-ups are cancelled (never deleted),
  // so they stop counting in the agenda, the seller block and the daily digest.
  if (toStage.category === CONVERTED_CATEGORY || toStage.category === CANCELLED_CATEGORY) {
    const reason = `el prospecto pasó a ${toStage.name}`;
    const closed = await tx
      .update(followUps)
      .set({
        status: "cancelled",
        notes: sql`concat_ws(E'\n', ${followUps.notes}, ${`Cancelado automáticamente: ${reason}`}::text)`,
      })
      .where(
        and(
          eq(followUps.tenantId, ctx.tenantId),
          eq(followUps.prospectId, prospect.id),
          eq(followUps.status, "pending"),
        ),
      )
      .returning({ id: followUps.id, title: followUps.title });
    for (const f of closed) {
      await recordActivity(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        action: "follow_up.cancelled",
        entityType: "follow_up",
        entityId: f.id,
        entityLabel: f.title,
        branchId: prospect.branchId,
        changes: { status: { from: "pending", to: "cancelled" } },
        metadata: { prospectId: prospect.id, reason, automatic: true },
      });
    }
  }

  return { changed: true, convertedAt };
}
