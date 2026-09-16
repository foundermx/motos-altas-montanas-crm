import "server-only";

import { and, eq } from "drizzle-orm";

import { db, type DbExecutor } from "@/db/client";
import { pipelineStages, type PipelineStage } from "@/db/schema/catalogs";
import { AppError } from "@/lib/errors/app-error";
import type { TenantContext } from "@/lib/tenant/types";

/**
 * Full stage row of the current tenant (active or not) or NOT_FOUND. Accepts a transaction
 * handle so rule checks read consistent data. (For selects use `getStageOrThrow` in get-catalog-options.)
 */
export async function getStageRowOrThrow(
  ctx: TenantContext,
  id: string,
  executor: DbExecutor = db,
): Promise<PipelineStage> {
  const [row] = await executor
    .select()
    .from(pipelineStages)
    .where(and(eq(pipelineStages.id, id), eq(pipelineStages.tenantId, ctx.tenantId)))
    .limit(1);
  if (!row) throw AppError.notFound("Etapa");
  return row;
}
