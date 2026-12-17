"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { catalogItems } from "@/db/schema/catalogs";
import { OUTCOME_STAGE_CATEGORIES } from "@/features/prospects/services/stage-history-rules";
import { diffChanges, recordActivity } from "@/lib/audit";
import { runAction } from "@/lib/actions/run-action";
import { AppError } from "@/lib/errors/app-error";
import type { TenantContext } from "@/lib/tenant/types";

import { getStageOrThrow } from "../queries/get-catalog-options";
import { getCatalogItemOrThrow } from "../queries/get-catalog-item-or-throw";
import { listCatalogItemsOfType } from "../queries/list-catalog-items-with-usage";
import {
  createCatalogItemSchema,
  reorderCatalogItemsSchema,
  setCatalogItemActiveSchema,
  updateCatalogItemSchema,
} from "../schemas/catalog-item-schema";
import { assertCanDeactivateCatalogItem } from "../services/catalog-item-rules";
import { assertValidReorder, sortOrderFor } from "../services/stage-rules";

const AUDITED_FIELDS = ["label", "color", "stageId"] as const;

/** "Lleva a la etapa": outcomes only, a stage of this tenant an outcome may lead to. */
async function outcomeStageId(
  ctx: TenantContext,
  input: { type: string; stageId?: string | null },
): Promise<string | null> {
  if (input.type !== "interaction_outcome" || !input.stageId) return null;
  const stage = await getStageOrThrow(ctx, input.stageId);
  if (!OUTCOME_STAGE_CATEGORIES.includes(stage.category)) {
    const message = "Un resultado solo puede llevar a una etapa de contacto, interés o seguimiento";
    throw AppError.validation(message, { stageId: [message] });
  }
  return stage.id;
}

function revalidate() {
  revalidatePath("/catalogs");
  revalidatePath("/prospects");
}

export async function createCatalogItem(input: unknown) {
  return runAction(
    {
      schema: createCatalogItemSchema,
      permission: "catalogs:manage",
      handler: async ({ input, ctx }) => {
        const stageId = await outcomeStageId(ctx, input);
        const item = await db.transaction(async (tx) => {
          const existing = await listCatalogItemsOfType(ctx, input.type, tx);
          const [row] = await tx
            .insert(catalogItems)
            .values({
              tenantId: ctx.tenantId,
              type: input.type,
              label: input.label,
              color: input.color,
              stageId,
              sortOrder: sortOrderFor(existing.length),
            })
            .returning();
          if (!row) throw new Error("insert returned no row");
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "catalog.created",
            entityType: "catalog_item",
            entityId: row.id,
            entityLabel: row.label,
            metadata: { type: row.type },
          });
          return row;
        });
        revalidate();
        return { id: item.id };
      },
    },
    input,
  );
}

export async function updateCatalogItem(input: unknown) {
  return runAction(
    {
      schema: updateCatalogItemSchema,
      permission: "catalogs:manage",
      handler: async ({ input, ctx }) => {
        const stageId = await outcomeStageId(ctx, input);
        await db.transaction(async (tx) => {
          const before = await getCatalogItemOrThrow(ctx, input.type, input.id, tx);
          await tx
            .update(catalogItems)
            .set({ label: input.label, color: input.color, stageId })
            .where(and(eq(catalogItems.id, input.id), eq(catalogItems.tenantId, ctx.tenantId)));
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "catalog.updated",
            entityType: "catalog_item",
            entityId: input.id,
            entityLabel: input.label,
            changes: diffChanges(
              before,
              { label: input.label, color: input.color, stageId },
              AUDITED_FIELDS,
            ),
            metadata: { type: input.type },
          });
        });
        revalidate();
        return { id: input.id };
      },
    },
    input,
  );
}

export async function reorderCatalogItems(input: unknown) {
  return runAction(
    {
      schema: reorderCatalogItemsSchema,
      permission: "catalogs:manage",
      handler: async ({ input, ctx }) => {
        await db.transaction(async (tx) => {
          const all = await listCatalogItemsOfType(ctx, input.type, tx);
          assertValidReorder(
            all.map((i) => i.id),
            input.ids,
          );
          for (const [index, id] of input.ids.entries()) {
            await tx
              .update(catalogItems)
              .set({ sortOrder: sortOrderFor(index) })
              .where(and(eq(catalogItems.id, id), eq(catalogItems.tenantId, ctx.tenantId)));
          }
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "catalog.updated",
            entityType: "catalog_item",
            entityId: ctx.tenantId,
            entityLabel: `Orden del catálogo ${input.type}`,
            metadata: { type: input.type, order: input.ids },
          });
        });
        revalidate();
        return { ok: true };
      },
    },
    input,
  );
}

export async function setCatalogItemActive(input: unknown) {
  return runAction(
    {
      schema: setCatalogItemActiveSchema,
      permission: "catalogs:manage",
      handler: async ({ input, ctx }) => {
        await db.transaction(async (tx) => {
          const all = await listCatalogItemsOfType(ctx, input.type, tx);
          const before = all.find((i) => i.id === input.id);
          if (!before) await getCatalogItemOrThrow(ctx, input.type, input.id, tx);
          if (!before || before.isActive === input.isActive) return;
          if (!input.isActive) assertCanDeactivateCatalogItem(all, input.id);
          await tx
            .update(catalogItems)
            .set({ isActive: input.isActive })
            .where(and(eq(catalogItems.id, input.id), eq(catalogItems.tenantId, ctx.tenantId)));
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: input.isActive ? "catalog.activated" : "catalog.deactivated",
            entityType: "catalog_item",
            entityId: input.id,
            entityLabel: before.label,
            metadata: { type: input.type },
          });
        });
        revalidate();
        return { id: input.id };
      },
    },
    input,
  );
}
