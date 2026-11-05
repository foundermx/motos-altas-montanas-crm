import "server-only";

import { and, eq, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { catalogItems } from "@/db/schema/catalogs";
import { prospects } from "@/db/schema/prospects";
import type { TenantContext } from "@/lib/tenant/types";

import { chooseBucket, enumerateBuckets } from "../lib/buckets";
import { groupSourceSeries, UNKNOWN_LABEL, type SourceSeries } from "../lib/group-sources";
import type { DashboardFilters } from "../schemas/dashboard-filters-schema";
import { bucketExpr } from "./get-charts";
import { bucketTimeZone, prospectScopeWhere } from "./shared";

export type { SourceSeries };

/**
 * Prospects created in the period by lead source (catalog `lead_source`), counted per day/week/
 * month like the other period charts. Left join: prospects without a source still count, under
 * "Sin fuente".
 */
export async function getProspectsBySource(
  ctx: TenantContext,
  filters: DashboardFilters,
): Promise<SourceSeries[]> {
  const { range } = filters;
  const tz = bucketTimeZone(ctx);
  const bucket = chooseBucket(range);
  const rows = await db
    .select({
      sourceId: prospects.sourceId,
      label: catalogItems.label,
      bucket: bucketExpr(prospects.createdAt, bucket, tz),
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
        sql`${prospects.createdAt} >= ${range.from.toISOString()}::timestamptz and ${prospects.createdAt} <= ${range.to.toISOString()}::timestamptz`,
      ),
    )
    .groupBy(prospects.sourceId, catalogItems.label, sql`3`);

  return groupSourceSeries(
    rows.map((r) => ({ ...r, label: r.label ?? UNKNOWN_LABEL })),
    enumerateBuckets(range, bucket, tz),
  );
}
