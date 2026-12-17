import "server-only";

import { and, asc, eq, isNull, sql, type SQL } from "drizzle-orm";

import { db, type DbExecutor } from "@/db/client";
import {
  catalogItems,
  pipelineStages,
  type CatalogItem,
  type CatalogType,
} from "@/db/schema/catalogs";
import { followUps } from "@/db/schema/follow-ups";
import { interactions } from "@/db/schema/interactions";
import { prospects } from "@/db/schema/prospects";
import { assertCan } from "@/lib/permissions/can";
import type { TenantContext } from "@/lib/tenant/types";

export type CatalogItemWithUsage = {
  id: string;
  type: CatalogType;
  label: string;
  color: string | null;
  sortOrder: number;
  isActive: boolean;
  /** Outcomes: stage the outcome leads to ("Lleva a la etapa"). */
  stageId: string | null;
  stageName: string | null;
  /** Rows referencing the item (what is counted depends on the type). */
  usageCount: number;
};

/**
 * Correlated count subqueries per type (summed in the outer select):
 *  - contact_method / lead_source / financing_company → non-deleted prospects
 *  - interaction_type             → interactions + follow-ups
 *  - interaction_outcome          → interactions
 */
function usageCounts(tenantId: string, type: CatalogType): SQL[] {
  const liveProspects = and(eq(prospects.tenantId, tenantId), isNull(prospects.deletedAt));
  const inInteractions = eq(interactions.tenantId, tenantId);
  switch (type) {
    case "contact_method":
      return [
        sql`(select count(*) from ${prospects} where ${liveProspects} and ${prospects.contactMethodId} = ${catalogItems.id})`,
      ];
    case "lead_source":
      return [
        sql`(select count(*) from ${prospects} where ${liveProspects} and ${prospects.sourceId} = ${catalogItems.id})`,
      ];
    case "financing_company":
      return [
        sql`(select count(*) from ${prospects} where ${liveProspects} and ${prospects.financingCompanyId} = ${catalogItems.id})`,
      ];
    case "interaction_type":
      return [
        sql`(select count(*) from ${interactions} where ${inInteractions} and ${interactions.typeId} = ${catalogItems.id})`,
        sql`(select count(*) from ${followUps} where ${eq(followUps.tenantId, tenantId)} and ${followUps.typeId} = ${catalogItems.id})`,
      ];
    case "interaction_outcome":
      return [
        sql`(select count(*) from ${interactions} where ${inInteractions} and ${interactions.outcomeId} = ${catalogItems.id})`,
      ];
  }
}

/** Every item of one catalog type (active and inactive), ordered, with usage. Admin only. */
export async function listCatalogItemsWithUsage(
  ctx: TenantContext,
  type: CatalogType,
): Promise<CatalogItemWithUsage[]> {
  assertCan(ctx, "catalogs:manage");

  const usage = sql.join(usageCounts(ctx.tenantId, type), sql` + `);

  return db
    .select({
      id: catalogItems.id,
      type: catalogItems.type,
      label: catalogItems.label,
      color: catalogItems.color,
      sortOrder: catalogItems.sortOrder,
      isActive: catalogItems.isActive,
      stageId: catalogItems.stageId,
      stageName: pipelineStages.name,
      usageCount: sql<number>`(${usage})::int`,
    })
    .from(catalogItems)
    .leftJoin(
      pipelineStages,
      and(
        eq(pipelineStages.id, catalogItems.stageId),
        eq(pipelineStages.tenantId, catalogItems.tenantId),
      ),
    )
    .where(and(eq(catalogItems.tenantId, ctx.tenantId), eq(catalogItems.type, type)))
    .orderBy(asc(catalogItems.sortOrder), asc(catalogItems.label));
}

/** All items of one type of the tenant (no usage), for rule checks inside actions/transactions. */
export async function listCatalogItemsOfType(
  ctx: TenantContext,
  type: CatalogType,
  executor: DbExecutor = db,
): Promise<CatalogItem[]> {
  return executor
    .select()
    .from(catalogItems)
    .where(and(eq(catalogItems.tenantId, ctx.tenantId), eq(catalogItems.type, type)))
    .orderBy(asc(catalogItems.sortOrder), asc(catalogItems.label));
}
