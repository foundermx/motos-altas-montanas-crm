import "server-only";

import { and, eq, sql } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { followUps } from "@/db/schema/follow-ups";
import { prospects, type Prospect } from "@/db/schema/prospects";
import { recordActivity } from "@/lib/audit/record-activity";
import { AppError } from "@/lib/errors/app-error";
import { can } from "@/lib/permissions/can";
import type { TenantContext } from "@/lib/tenant/types";
import { fullName } from "@/lib/utils/format";
import { getStageOrThrow, type StageOption } from "@/features/catalogs/queries/get-catalog-options";
import { countContactInteractions } from "@/features/interactions/queries/contact-interactions";

import { assertCanCancel, CANCELLED_CATEGORY, isCancellation } from "./cancel-rules";
import {
  CONVERTED_CATEGORY,
  isConversion,
  isReopening,
  REOPEN_FORBIDDEN_MESSAGE,
  stageConversionBlocker,
} from "./convert-rules";
import {
  BACK_TO_NEW_REASON_MESSAGE,
  backToNewNeedsReason,
  MIN_BACK_TO_NEW_REASON_LENGTH,
  NEEDS_CONTACT_MESSAGE,
  needsContact,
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
  if (
    needsContact(toStage.category) &&
    (await countContactInteractions(tx, ctx.tenantId, prospect.id)) === 0
  ) {
    throw AppError.businessRule(NEEDS_CONTACT_MESSAGE);
  }
  if (
    toStage.category === NEW_CATEGORY &&
    (opts.note ?? "").trim().length < MIN_BACK_TO_NEW_REASON_LENGTH
  ) {
    const contacted = (await countContactInteractions(tx, ctx.tenantId, prospect.id)) > 0;
    if (backToNewNeedsReason(fromStage.category, toStage.category, contacted)) {
      throw AppError.validation(BACK_TO_NEW_REASON_MESSAGE, { note: [BACK_TO_NEW_REASON_MESSAGE] });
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
