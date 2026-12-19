import "server-only";

import { and, asc, eq } from "drizzle-orm";

import { db } from "@/db/client";
import {
  catalogItems,
  pipelineStages,
  type CatalogType,
  type PipelineStageCategory,
} from "@/db/schema/catalogs";
import { stageColorSql } from "@/features/catalogs/stage-color";
import { AppError } from "@/lib/errors/app-error";
import type { TenantContext } from "@/lib/tenant/types";

export type StageOption = {
  id: string;
  name: string;
  color: string;
  category: PipelineStageCategory;
  sortOrder: number;
  isDefault: boolean;
  isActive: boolean;
};

/** Active pipeline stages of the tenant in funnel order. */
export async function getActiveStages(ctx: TenantContext): Promise<StageOption[]> {
  return db
    .select({
      id: pipelineStages.id,
      name: pipelineStages.name,
      color: stageColorSql(pipelineStages.category),
      category: pipelineStages.category,
      sortOrder: pipelineStages.sortOrder,
      isDefault: pipelineStages.isDefault,
      isActive: pipelineStages.isActive,
    })
    .from(pipelineStages)
    .where(and(eq(pipelineStages.tenantId, ctx.tenantId), eq(pipelineStages.isActive, true)))
    .orderBy(asc(pipelineStages.sortOrder), asc(pipelineStages.name));
}

/**
 * Ids of the tenant's inactive stages, in funnel order. The reorder action expects the full
 * stage list, so callers that only render active stages append these.
 */
export async function getInactiveStageIds(ctx: TenantContext): Promise<string[]> {
  const rows = await db
    .select({ id: pipelineStages.id })
    .from(pipelineStages)
    .where(and(eq(pipelineStages.tenantId, ctx.tenantId), eq(pipelineStages.isActive, false)))
    .orderBy(asc(pipelineStages.sortOrder), asc(pipelineStages.name));
  return rows.map((r) => r.id);
}

/** The stage new prospects start in. Falls back to the first active stage. */
export async function getDefaultStage(ctx: TenantContext): Promise<StageOption> {
  const stages = await getActiveStages(ctx);
  const stage = stages.find((s) => s.isDefault) ?? stages[0];
  if (!stage)
    throw AppError.businessRule("No hay etapas de pipeline activas. Configura los catálogos.");
  return stage;
}

/** Loads a stage of the current tenant (active or not) or throws NOT_FOUND. */
export async function getStageOrThrow(ctx: TenantContext, stageId: string): Promise<StageOption> {
  const [row] = await db
    .select({
      id: pipelineStages.id,
      name: pipelineStages.name,
      color: stageColorSql(pipelineStages.category),
      category: pipelineStages.category,
      sortOrder: pipelineStages.sortOrder,
      isDefault: pipelineStages.isDefault,
      isActive: pipelineStages.isActive,
    })
    .from(pipelineStages)
    .where(and(eq(pipelineStages.id, stageId), eq(pipelineStages.tenantId, ctx.tenantId)))
    .limit(1);
  if (!row) throw AppError.notFound("Etapa");
  return row;
}

export type CatalogOption = {
  id: string;
  label: string;
  color: string | null;
  sortOrder: number;
  isActive: boolean;
  /** Interaction outcomes: the stage it leads to ("Lleva a la etapa"). */
  stageId: string | null;
};

/** Active items of one catalog type, ordered. */
export async function getCatalogOptions(
  ctx: TenantContext,
  type: CatalogType,
): Promise<CatalogOption[]> {
  return db
    .select({
      id: catalogItems.id,
      label: catalogItems.label,
      color: catalogItems.color,
      sortOrder: catalogItems.sortOrder,
      isActive: catalogItems.isActive,
      stageId: catalogItems.stageId,
    })
    .from(catalogItems)
    .where(
      and(
        eq(catalogItems.tenantId, ctx.tenantId),
        eq(catalogItems.type, type),
        eq(catalogItems.isActive, true),
      ),
    )
    .orderBy(asc(catalogItems.sortOrder), asc(catalogItems.label));
}

/**
 * Validates that a catalog item id belongs to the tenant and type (for server-side input checks).
 * Returns the item's stage link (interaction outcomes).
 */
export async function assertCatalogItem(
  ctx: TenantContext,
  type: CatalogType,
  id: string,
): Promise<{ id: string; stageId: string | null }> {
  const [row] = await db
    .select({ id: catalogItems.id, stageId: catalogItems.stageId })
    .from(catalogItems)
    .where(
      and(
        eq(catalogItems.id, id),
        eq(catalogItems.tenantId, ctx.tenantId),
        eq(catalogItems.type, type),
      ),
    )
    .limit(1);
  if (!row) throw AppError.validation("Selección inválida", { [`${type}Id`]: ["Valor inválido"] });
  return row;
}
