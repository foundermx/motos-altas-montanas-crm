import "server-only";

import { and, count, eq, isNull, ne, or, sql, type AnyColumn, type SQL } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { catalogItems, pipelineStages } from "@/db/schema/catalogs";
import { interactions } from "@/db/schema/interactions";

/**
 * An interaction counts as contact unless it was deleted or its outcome leads to a Nuevo stage
 * ("No contestó", "Incontactable": set in Catálogos, never by name). No outcome counts as contact.
 */
export async function countContactInteractions(
  db: DbExecutor,
  tenantId: string,
  prospectId: string,
  opts: { excludeId?: string } = {},
): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(interactions)
    .leftJoin(
      catalogItems,
      and(
        eq(catalogItems.tenantId, interactions.tenantId),
        eq(catalogItems.id, interactions.outcomeId),
      ),
    )
    .leftJoin(
      pipelineStages,
      and(
        eq(pipelineStages.tenantId, catalogItems.tenantId),
        eq(pipelineStages.id, catalogItems.stageId),
      ),
    )
    .where(
      and(
        eq(interactions.tenantId, tenantId),
        eq(interactions.prospectId, prospectId),
        isNull(interactions.deletedAt),
        or(isNull(pipelineStages.category), ne(pipelineStages.category, "new")),
        opts.excludeId ? ne(interactions.id, opts.excludeId) : undefined,
      ),
    );
  return row?.total ?? 0;
}

/**
 * Same rule as a correlated `exists` for list and detail queries. Inner tables use their own
 * aliases and the outer column is interpolated through a nested `sql` (a flat one loses the
 * table names, see prospect-activity.ts).
 */
export function hasContactSql(tenantId: string, prospectId: AnyColumn): SQL<boolean> {
  return sql<boolean>`${sql`exists (
    select 1 from interactions ci
    left join catalog_items co on co.tenant_id = ci.tenant_id and co.id = ci.outcome_id
    left join pipeline_stages cs on cs.tenant_id = co.tenant_id and cs.id = co.stage_id
    where ci.tenant_id = ${tenantId} and ci.prospect_id = ${prospectId}
      and ci.deleted_at is null and (cs.category is null or cs.category <> 'new'))`}`;
}
