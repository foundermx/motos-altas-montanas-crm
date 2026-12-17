"use server";

import { and, eq, lt, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { followUps } from "@/db/schema/follow-ups";
import { assertCatalogItem } from "@/features/catalogs/queries/get-catalog-options";
import { assertAssignable } from "@/features/users/queries/get-assignable-users";
import { diffChanges, recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";
import type { TenantContext } from "@/lib/tenant/types";
import { runAction } from "@/lib/actions/run-action";
import { formatDate } from "@/lib/utils/format";
import { tenantTimeZone } from "@/lib/utils/time-zone";

import { overdueCutoff } from "../queries/count-overdue-follow-ups";
import { getFollowUpOrThrow } from "../queries/get-follow-up-or-throw";
import { updateFollowUpSchema } from "../schemas/follow-up-schema";
import {
  exceedsFollowUpHorizon,
  isOverdueLocked,
  isPastDueAt,
  latestRescheduleDueAt,
  MAX_FOLLOW_UP_MONTHS_AHEAD,
  MAX_OVERDUE_RESCHEDULES,
  MIN_OVERDUE_NOTE_LENGTH,
  overdueReschedulesLeft,
  PAST_DUE_AT_MESSAGE,
  tenantFollowUpRescheduleDays,
} from "../services/follow-up-limits";
import { revalidateFollowUpPaths } from "../services/revalidate";

const AUDITED_FIELDS = ["title", "typeId", "dueAt", "assignedUserId", "notes"] as const;

function reschedulesExhausted(): AppError {
  return AppError.businessRule(
    `Este seguimiento ya venció y se reprogramó ${MAX_OVERDUE_RESCHEDULES} veces: complétalo o pídele a un gerente que lo mueva`,
  );
}

/** A seller moving an overdue follow-up: written reason, within the tenant's limits. */
function assertLockedReschedule(
  ctx: TenantContext,
  dueAt: Date,
  reason: string | null | undefined,
  usedCount: number,
  now: Date,
): string {
  if (overdueReschedulesLeft(usedCount) === 0) throw reschedulesExhausted();
  if (!reason || reason.length < MIN_OVERDUE_NOTE_LENGTH) {
    throw AppError.validation("Escribe el motivo para reprogramar un seguimiento que ya venció", {
      rescheduleReason: ["Describe el motivo"],
    });
  }
  const days = tenantFollowUpRescheduleDays(ctx.tenant.settings);
  const limit = latestRescheduleDueAt(now, days, tenantTimeZone(ctx));
  if (dueAt.getTime() > limit.getTime()) {
    const message = `Un seguimiento que ya venció se puede mover hasta ${days === 1 ? "1 día" : `${days} días`} (a más tardar el ${formatDate(limit)})`;
    throw AppError.validation(message, { dueAt: [message] });
  }
  return reason;
}

/** Edits or reschedules a pending follow-up. Only provided fields change. */
export async function updateFollowUp(input: unknown) {
  return runAction(
    {
      schema: updateFollowUpSchema,
      permission: "follow_ups:manage",
      handler: async ({ input, ctx }) => {
        const { id, rescheduleReason, ...patch } = input;
        const { followUp: before, prospect } = await getFollowUpOrThrow(ctx, id);
        if (before.status !== "pending") {
          throw AppError.businessRule("Solo se pueden editar seguimientos pendientes");
        }

        const now = new Date();
        const dueChanges =
          patch.dueAt !== undefined && patch.dueAt.getTime() !== before.dueAt.getTime();
        if (dueChanges && isPastDueAt(patch.dueAt!, now)) {
          throw AppError.validation(PAST_DUE_AT_MESSAGE, { dueAt: [PAST_DUE_AT_MESSAGE] });
        }
        if (dueChanges && exceedsFollowUpHorizon(patch.dueAt!, now)) {
          throw AppError.validation(`Máximo ${MAX_FOLLOW_UP_MONTHS_AHEAD} meses a futuro`, {
            dueAt: [`Máximo ${MAX_FOLLOW_UP_MONTHS_AHEAD} meses a futuro`],
          });
        }
        const lockedReason =
          dueChanges && isOverdueLocked(ctx, before, overdueCutoff(ctx))
            ? assertLockedReschedule(
                ctx,
                patch.dueAt!,
                rescheduleReason,
                before.overdueRescheduleCount,
                now,
              )
            : null;

        const fields: Partial<typeof before> = {};
        if (patch.title !== undefined) fields.title = patch.title;
        if (patch.dueAt !== undefined) fields.dueAt = patch.dueAt;
        if (patch.notes !== undefined) fields.notes = patch.notes;
        if (patch.typeId !== undefined) {
          if (patch.typeId) await assertCatalogItem(ctx, "interaction_type", patch.typeId);
          fields.typeId = patch.typeId;
        }
        if (patch.assignedUserId !== undefined && patch.assignedUserId !== null) {
          if (patch.assignedUserId !== before.assignedUserId) {
            await assertAssignable(ctx, patch.assignedUserId, prospect.branchId);
          }
          fields.assignedUserId = patch.assignedUserId;
        }

        if (lockedReason) {
          const notes = fields.notes ?? before.notes;
          fields.notes = `${notes ? `${notes}\n\n` : ""}Reprogramado: ${lockedReason}`;
        }

        const changes = diffChanges(before, fields, AUDITED_FIELDS);
        if (Object.keys(changes).length === 0) return { id };

        await db.transaction(async (tx) => {
          // The count is re-checked in the UPDATE so two simultaneous reschedules cannot both pass.
          const updated = await tx
            .update(followUps)
            .set(
              lockedReason
                ? {
                    ...fields,
                    overdueRescheduleCount: sql`${followUps.overdueRescheduleCount} + 1`,
                  }
                : fields,
            )
            .where(
              and(
                eq(followUps.id, id),
                eq(followUps.tenantId, ctx.tenantId),
                lockedReason
                  ? lt(followUps.overdueRescheduleCount, MAX_OVERDUE_RESCHEDULES)
                  : undefined,
              ),
            )
            .returning({ id: followUps.id });
          if (updated.length === 0) {
            throw lockedReason ? reschedulesExhausted() : AppError.notFound("Seguimiento");
          }
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "follow_up.updated",
            entityType: "follow_up",
            entityId: id,
            entityLabel: fields.title ?? before.title,
            branchId: prospect.branchId,
            changes,
            metadata: { prospectId: prospect.id },
          });
        });

        revalidateFollowUpPaths(prospect.id);
        return { id };
      },
    },
    input,
  );
}
