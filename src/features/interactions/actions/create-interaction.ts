"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { interactions } from "@/db/schema/interactions";
import { prospects } from "@/db/schema/prospects";
import type { Prospect } from "@/db/schema/prospects";
import {
  assertCatalogItem,
  getStageOrThrow,
} from "@/features/catalogs/queries/get-catalog-options";
import { getProspectOrThrow } from "@/features/prospects/queries/get-prospect-or-throw";
import { applyStageChange } from "@/features/prospects/services/change-stage";
import { outcomeStageOffer } from "@/features/prospects/services/stage-history-rules";
import { recordActivity } from "@/lib/audit";
import { runAction } from "@/lib/actions/run-action";
import { AppError } from "@/lib/errors/app-error";
import { assertCan } from "@/lib/permissions/can";
import type { TenantContext } from "@/lib/tenant/types";
import { fullName } from "@/lib/utils/format";
import { tenantTimeZone } from "@/lib/utils/time-zone";

import { getCatalogLabels } from "../queries/get-interaction-or-throw";
import {
  createInteractionSchema,
  earliestInteractionAt,
  interactionRangeMessage,
} from "../schemas/interaction-schema";

/** "Mover a <etapa>": only the stage the outcome leads to, when it is further along. */
async function outcomeStageMove(
  ctx: TenantContext,
  prospect: Prospect,
  outcomeStageId: string | null,
  stageId: string,
) {
  assertCan(ctx, "prospects:update");
  if (outcomeStageId !== stageId) {
    throw AppError.validation("Ese resultado no lleva a esa etapa", {
      stageId: ["Ese resultado no lleva a esa etapa"],
    });
  }
  const [from, to] = await Promise.all([
    getStageOrThrow(ctx, prospect.stageId),
    getStageOrThrow(ctx, stageId),
  ]);
  if (!outcomeStageOffer(from, to)) {
    throw AppError.businessRule("El prospecto ya está en esa etapa o más adelante");
  }
  return { from, to };
}

/**
 * Logs an interaction with a prospect. The actor is always the author (`userId = ctx.userId`).
 * With `stageId` (the outcome's "Lleva a la etapa", kept checked in the form) the prospect moves
 * to that stage in the same transaction, through the regular `applyStageChange`.
 */
export async function createInteraction(input: unknown) {
  return runAction(
    {
      schema: createInteractionSchema,
      permission: "interactions:create",
      handler: async ({ input, ctx }) => {
        const prospect = await getProspectOrThrow(ctx, input.prospectId);
        const timeZone = tenantTimeZone(ctx);
        const earliest = earliestInteractionAt(prospect.createdAt, timeZone);
        if (input.occurredAt < earliest) {
          const message = interactionRangeMessage(earliest, timeZone);
          throw AppError.validation(message, { occurredAt: [message] });
        }
        await assertCatalogItem(ctx, "interaction_type", input.typeId);
        const outcome = input.outcomeId
          ? await assertCatalogItem(ctx, "interaction_outcome", input.outcomeId)
          : null;
        const move = input.stageId
          ? await outcomeStageMove(ctx, prospect, outcome?.stageId ?? null, input.stageId)
          : null;
        const labels = await getCatalogLabels(ctx, [input.typeId, input.outcomeId ?? ""]);
        const typeLabel = labels.get(input.typeId) ?? "Interacción";
        const outcomeLabel = input.outcomeId ? (labels.get(input.outcomeId) ?? null) : null;
        const occurredAtIso = input.occurredAt.toISOString();

        const id = await db.transaction(async (tx) => {
          const [row] = await tx
            .insert(interactions)
            .values({
              tenantId: ctx.tenantId,
              prospectId: prospect.id,
              userId: ctx.userId,
              typeId: input.typeId,
              outcomeId: input.outcomeId ?? null,
              occurredAt: input.occurredAt,
              notes: input.notes ?? null,
            })
            .returning({ id: interactions.id });
          if (!row) throw new Error("insert returned no row");

          // Last contact only moves forward (a backdated interaction never rewinds it). The lead
          // itself is not edited: `updatedAt` stays, so deleting this interaction later leaves no
          // trace in "Última actividad".
          await tx
            .update(prospects)
            .set({
              lastContactAt: sql`greatest(coalesce(${prospects.lastContactAt}, ${occurredAtIso}::timestamptz), ${occurredAtIso}::timestamptz)`,
              updatedAt: sql`${prospects.updatedAt}`,
            })
            .where(and(eq(prospects.id, prospect.id), eq(prospects.tenantId, ctx.tenantId)));

          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "interaction.created",
            entityType: "interaction",
            entityId: row.id,
            entityLabel: `${typeLabel} · ${fullName(prospect.firstName, prospect.lastName)}`,
            branchId: prospect.branchId,
            metadata: {
              prospectId: prospect.id,
              typeLabel,
              outcomeLabel,
              occurredAt: occurredAtIso,
            },
          });
          if (move) {
            await applyStageChange(tx, ctx, prospect, move.to, {
              fromStage: move.from,
              lostReason: input.lostReason ?? null,
            });
          }
          return row.id;
        });

        revalidatePath(`/prospects/${prospect.id}`);
        revalidatePath("/prospects");
        if (move) revalidatePath("/pipeline");
        return { id };
      },
    },
    input,
  );
}
