import "server-only";

import { and, eq, sql } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { interactions } from "@/db/schema/interactions";
import { prospects, type Prospect } from "@/db/schema/prospects";
import {
  assertCatalogItem,
  getStageOrThrow,
} from "@/features/catalogs/queries/get-catalog-options";
import {
  assertDueAt,
  insertFollowUp,
  prepareFollowUp,
} from "@/features/follow-ups/services/schedule-follow-up";
import { applyStageChange } from "@/features/prospects/services/change-stage";
import { outcomeStageOffer } from "@/features/prospects/services/stage-history-rules";
import { recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";
import { assertCan } from "@/lib/permissions/can";
import type { TenantContext } from "@/lib/tenant/types";
import { fullName } from "@/lib/utils/format";

import { getCatalogLabels } from "../queries/get-interaction-or-throw";
import type { ContactInput } from "../schemas/interaction-schema";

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
 * Validates a contact with a lead (type, outcome, the stage it moves to and the next follow-up)
 * before anything is written. Shared by logging an interaction and completing a follow-up, so both
 * save everything in one transaction under the same rules. `prospect` must come from a
 * scope-checked query.
 */
export async function prepareContact(
  ctx: TenantContext,
  prospect: Prospect,
  input: ContactInput & { typeId: string },
  now: Date,
) {
  await assertCatalogItem(ctx, "interaction_type", input.typeId);
  const outcome = input.outcomeId
    ? await assertCatalogItem(ctx, "interaction_outcome", input.outcomeId)
    : null;
  const move = input.stageId
    ? await outcomeStageMove(ctx, prospect, outcome?.stageId ?? null, input.stageId)
    : null;
  let next = null;
  if (input.nextFollowUp) {
    assertCan(ctx, "follow_ups:manage");
    assertDueAt(input.nextFollowUp.dueAt, now, "nextDueAt");
    next = await prepareFollowUp(
      ctx,
      prospect,
      move?.to ?? (await getStageOrThrow(ctx, prospect.stageId)),
      { typeId: input.typeId, ...input.nextFollowUp },
    );
  }
  const labels = await getCatalogLabels(ctx, [input.typeId, input.outcomeId ?? ""]);
  return {
    typeId: input.typeId,
    outcomeId: input.outcomeId ?? null,
    typeLabel: labels.get(input.typeId) ?? "Interacción",
    outcomeLabel: input.outcomeId ? (labels.get(input.outcomeId) ?? null) : null,
    lostReason: input.lostReason ?? null,
    move,
    next,
  };
}

/** Writes the interaction, last contact, stage move and next follow-up. Returns the interaction id. */
export async function writeContact(
  tx: DbExecutor,
  ctx: TenantContext,
  prospect: Prospect,
  contact: Awaited<ReturnType<typeof prepareContact>>,
  entry: { occurredAt: Date; notes: string | null; followUpId?: string },
): Promise<string> {
  const occurredAtIso = entry.occurredAt.toISOString();
  const [row] = await tx
    .insert(interactions)
    .values({
      tenantId: ctx.tenantId,
      prospectId: prospect.id,
      userId: ctx.userId,
      typeId: contact.typeId,
      outcomeId: contact.outcomeId,
      occurredAt: entry.occurredAt,
      notes: entry.notes,
    })
    .returning({ id: interactions.id });
  if (!row) throw new Error("insert returned no row");

  // Last contact only moves forward (a backdated interaction never rewinds it). The lead itself is
  // not edited: `updatedAt` stays, so deleting this interaction later leaves no trace in "Última
  // actividad".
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
    entityLabel: `${contact.typeLabel} · ${fullName(prospect.firstName, prospect.lastName)}`,
    branchId: prospect.branchId,
    metadata: {
      prospectId: prospect.id,
      typeLabel: contact.typeLabel,
      outcomeLabel: contact.outcomeLabel,
      occurredAt: occurredAtIso,
      ...(entry.followUpId ? { followUpId: entry.followUpId } : {}),
    },
  });
  if (contact.move) {
    await applyStageChange(tx, ctx, prospect, contact.move.to, {
      fromStage: contact.move.from,
      lostReason: contact.lostReason,
    });
  }
  if (contact.next) await insertFollowUp(tx, ctx, prospect, contact.next);
  return row.id;
}
