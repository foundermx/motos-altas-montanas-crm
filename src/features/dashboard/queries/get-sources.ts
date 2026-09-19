import "server-only";

import { and, desc, eq, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { catalogItems } from "@/db/schema/catalogs";
import { prospects } from "@/db/schema/prospects";
import type { TenantContext } from "@/lib/tenant/types";

import { groupSources, UNKNOWN_LABEL, type SourceSlice } from "../lib/group-sources";
import type { DashboardFilters } from "../schemas/dashboard-filters-schema";
import { prospectScopeWhere } from "./shared";

export type { SourceSlice };

/**
 * Prospects created in the period grouped by lead source (catalog `lead_source`).
 * Left join: prospects without a source still count, under "Sin fuente".
 */
export async function getProspectsBySource(
  ctx: TenantContext,
  filters: DashboardFilters,
): Promise<SourceSlice[]> {
  const { from, to } = filters.range;
  const rows = await db
    .select({
      sourceId: prospects.sourceId,
      label: catalogItems.label,
      count: sql<number>`count(*)::int`,
    })
    .from(prospects)
    .leftJoin(
      catalogItems,
      and(
        eq(catalogItems.id, prospects.sourceId),
        eq(catalogItems.tenantId, prospects.tenantId),
        eq(catalogItems.type, "lead_source"),
      ),
    )
    .where(
      and(
        prospectScopeWhere(ctx, filters),
        // Dates inside raw sql templates must be serialized explicitly (postgres-js has no column mapper here).
        sql`${prospects.createdAt} >= ${from.toISOString()}::timestamptz and ${prospects.createdAt} <= ${to.toISOString()}::timestamptz`,
      ),
    )
    .groupBy(prospects.sourceId, catalogItems.label)
    .orderBy(desc(sql`count(*)`));

  return groupSources(
    rows.map((r) => ({
      sourceId: r.sourceId,
      label: r.label ?? UNKNOWN_LABEL,
      count: r.count,
    })),
  );
}
