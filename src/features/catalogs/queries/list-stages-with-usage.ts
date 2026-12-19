import "server-only";

import { and, asc, eq, isNull, sql } from "drizzle-orm";

import { db, type DbExecutor } from "@/db/client";
import { pipelineStages, type PipelineStage } from "@/db/schema/catalogs";
import { prospects } from "@/db/schema/prospects";
import { stageColorSql } from "@/features/catalogs/stage-color";
import { assertCan } from "@/lib/permissions/can";
import type { TenantContext } from "@/lib/tenant/types";

export type StageWithUsage = {
  id: string;
  name: string;
  color: string;
  category: PipelineStage["category"];
  sortOrder: number;
  isDefault: boolean;
  isActive: boolean;
  /** Non-deleted prospects of the tenant currently in this stage. */
  prospectCount: number;
};

/** Every stage of the tenant (active and inactive) in funnel order, with prospect usage. Admin only. */
export async function listStagesWithUsage(ctx: TenantContext): Promise<StageWithUsage[]> {
  assertCan(ctx, "catalogs:manage");

  const usage = db
    .select({
      stageId: prospects.stageId,
      count: sql<number>`count(*)::int`.as("prospect_count"),
    })
    .from(prospects)
    .where(and(eq(prospects.tenantId, ctx.tenantId), isNull(prospects.deletedAt)))
    .groupBy(prospects.stageId)
    .as("su");

  return db
    .select({
      id: pipelineStages.id,
      name: pipelineStages.name,
      color: stageColorSql(pipelineStages.category),
      category: pipelineStages.category,
      sortOrder: pipelineStages.sortOrder,
      isDefault: pipelineStages.isDefault,
      isActive: pipelineStages.isActive,
      prospectCount: sql<number>`coalesce(${usage.count}, 0)`,
    })
    .from(pipelineStages)
    .leftJoin(usage, eq(usage.stageId, pipelineStages.id))
    .where(eq(pipelineStages.tenantId, ctx.tenantId))
    .orderBy(asc(pipelineStages.sortOrder), asc(pipelineStages.name));
}

/** All stages of the tenant (no usage), for rule checks inside actions/transactions. */
export async function listAllStages(
  ctx: TenantContext,
  executor: DbExecutor = db,
): Promise<PipelineStage[]> {
  return executor
    .select()
    .from(pipelineStages)
    .where(eq(pipelineStages.tenantId, ctx.tenantId))
    .orderBy(asc(pipelineStages.sortOrder), asc(pipelineStages.name));
}
