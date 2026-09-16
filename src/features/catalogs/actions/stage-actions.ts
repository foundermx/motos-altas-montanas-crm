"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { pipelineStages } from "@/db/schema/catalogs";
import { diffChanges, recordActivity } from "@/lib/audit";
import { runAction } from "@/lib/actions/run-action";

import { getStageRowOrThrow } from "../queries/get-stage-or-throw";
import { listAllStages } from "../queries/list-stages-with-usage";
import {
  createStageSchema,
  reorderStagesSchema,
  setDefaultStageSchema,
  setStageActiveSchema,
  updateStageSchema,
} from "../schemas/stage-schema";
import {
  assertCanBeDefault,
  assertCanDeactivateStage,
  assertDefaultFlagChange,
  assertValidReorder,
  otherDefaultIds,
  sortOrderFor,
} from "../services/stage-rules";

const AUDITED_FIELDS = ["name", "color", "category", "isDefault"] as const;

function revalidate() {
  revalidatePath("/catalogs");
  revalidatePath("/pipeline");
  revalidatePath("/prospects");
  revalidatePath("/");
}

export async function createStage(input: unknown) {
  return runAction(
    {
      schema: createStageSchema,
      permission: "catalogs:manage",
      handler: async ({ input, ctx }) => {
        const stage = await db.transaction(async (tx) => {
          const existing = await listAllStages(ctx, tx);
          if (input.isDefault) {
            const demote = existing.filter((s) => s.isDefault).map((s) => s.id);
            if (demote.length) {
              await tx
                .update(pipelineStages)
                .set({ isDefault: false })
                .where(
                  and(
                    eq(pipelineStages.tenantId, ctx.tenantId),
                    inArray(pipelineStages.id, demote),
                  ),
                );
            }
          }
          const [row] = await tx
            .insert(pipelineStages)
            .values({
              tenantId: ctx.tenantId,
              name: input.name,
              color: input.color,
              category: input.category,
              isDefault: input.isDefault || existing.length === 0,
              sortOrder: sortOrderFor(existing.length),
            })
            .returning();
          if (!row) throw new Error("insert returned no row");
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "stage.created",
            entityType: "pipeline_stage",
            entityId: row.id,
            entityLabel: row.name,
            metadata: { category: row.category, isDefault: row.isDefault },
          });
          return row;
        });
        revalidate();
        return { id: stage.id };
      },
    },
    input,
  );
}

export async function updateStage(input: unknown) {
  return runAction(
    {
      schema: updateStageSchema,
      permission: "catalogs:manage",
      handler: async ({ input, ctx }) => {
        const { id, ...fields } = input;
        await db.transaction(async (tx) => {
          const before = await getStageRowOrThrow(ctx, id, tx);
          assertDefaultFlagChange(before, fields.isDefault);
          if (fields.isDefault && !before.isDefault) {
            const all = await listAllStages(ctx, tx);
            const demote = otherDefaultIds(all, id);
            if (demote.length) {
              await tx
                .update(pipelineStages)
                .set({ isDefault: false })
                .where(
                  and(
                    eq(pipelineStages.tenantId, ctx.tenantId),
                    inArray(pipelineStages.id, demote),
                  ),
                );
            }
          }
          await tx
            .update(pipelineStages)
            .set({
              name: fields.name,
              color: fields.color,
              category: fields.category,
              isDefault: fields.isDefault,
            })
            .where(and(eq(pipelineStages.id, id), eq(pipelineStages.tenantId, ctx.tenantId)));
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "stage.updated",
            entityType: "pipeline_stage",
            entityId: id,
            entityLabel: fields.name,
            changes: diffChanges(before, fields, AUDITED_FIELDS),
          });
        });
        revalidate();
        return { id };
      },
    },
    input,
  );
}

export async function reorderStages(input: unknown) {
  return runAction(
    {
      schema: reorderStagesSchema,
      permission: "catalogs:manage",
      handler: async ({ input, ctx }) => {
        await db.transaction(async (tx) => {
          const all = await listAllStages(ctx, tx);
          assertValidReorder(
            all.map((s) => s.id),
            input.ids,
          );
          for (const [index, id] of input.ids.entries()) {
            await tx
              .update(pipelineStages)
              .set({ sortOrder: sortOrderFor(index) })
              .where(and(eq(pipelineStages.id, id), eq(pipelineStages.tenantId, ctx.tenantId)));
          }
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "stage.reordered",
            entityType: "pipeline_stage",
            entityId: ctx.tenantId,
            entityLabel: "Etapas del pipeline",
            metadata: { order: input.ids },
          });
        });
        revalidate();
        return { ok: true };
      },
    },
    input,
  );
}

export async function setStageActive(input: unknown) {
  return runAction(
    {
      schema: setStageActiveSchema,
      permission: "catalogs:manage",
      handler: async ({ input, ctx }) => {
        await db.transaction(async (tx) => {
          const all = await listAllStages(ctx, tx);
          const before = all.find((s) => s.id === input.id);
          if (!before) await getStageRowOrThrow(ctx, input.id, tx); // throws NOT_FOUND
          if (!before || before.isActive === input.isActive) return;
          if (!input.isActive) assertCanDeactivateStage(all, input.id);
          await tx
            .update(pipelineStages)
            .set({ isActive: input.isActive })
            .where(and(eq(pipelineStages.id, input.id), eq(pipelineStages.tenantId, ctx.tenantId)));
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: input.isActive ? "stage.activated" : "stage.deactivated",
            entityType: "pipeline_stage",
            entityId: input.id,
            entityLabel: before.name,
          });
        });
        revalidate();
        return { id: input.id };
      },
    },
    input,
  );
}

export async function setDefaultStage(input: unknown) {
  return runAction(
    {
      schema: setDefaultStageSchema,
      permission: "catalogs:manage",
      handler: async ({ input, ctx }) => {
        await db.transaction(async (tx) => {
          const all = await listAllStages(ctx, tx);
          const target = all.find((s) => s.id === input.id);
          if (!target) await getStageRowOrThrow(ctx, input.id, tx);
          if (!target || target.isDefault) return;
          assertCanBeDefault(target);
          const demote = otherDefaultIds(all, input.id);
          if (demote.length) {
            await tx
              .update(pipelineStages)
              .set({ isDefault: false })
              .where(
                and(eq(pipelineStages.tenantId, ctx.tenantId), inArray(pipelineStages.id, demote)),
              );
          }
          await tx
            .update(pipelineStages)
            .set({ isDefault: true })
            .where(and(eq(pipelineStages.id, input.id), eq(pipelineStages.tenantId, ctx.tenantId)));
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "stage.updated",
            entityType: "pipeline_stage",
            entityId: input.id,
            entityLabel: target.name,
            changes: { isDefault: { from: false, to: true } },
          });
        });
        revalidate();
        return { id: input.id };
      },
    },
    input,
  );
}
