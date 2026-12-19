import "server-only";

import { and, asc, desc, eq, or, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { branches } from "@/db/schema/branches";
import { pipelineStages, type PipelineStageCategory } from "@/db/schema/catalogs";
import { followUps } from "@/db/schema/follow-ups";
import { prospects } from "@/db/schema/prospects";
import { stageColorSql } from "@/features/catalogs/stage-color";
import { can } from "@/lib/permissions/can";
import type { TenantContext } from "@/lib/tenant/types";

import { chooseBucket, enumerateBuckets, fillBuckets, type Bucket } from "../lib/buckets";
import { FUNNEL_CATEGORIES, STAGE_CATEGORY_LABELS } from "../lib/stage-categories";
import type { DashboardFilters } from "../schemas/dashboard-filters-schema";
import { bucketTimeZone, isOpenLead, prospectScopeWhere } from "./shared";

export type BucketPoint = { bucket: string; count: number };
export type StageSlice = {
  stageId: string;
  name: string;
  color: string;
  category: PipelineStageCategory;
  count: number;
};
export type FunnelStep = { category: PipelineStageCategory; label: string; count: number };
export type SellerPoint = { userId: string | null; name: string; count: number };
export type BranchPoint = {
  branchId: string;
  name: string;
  /** Open leads of the branch right now (not limited to the period). */
  openCount: number;
  newCount: number;
  convertedCount: number;
  pendingFollowUps: number;
};

export type DashboardCharts = {
  bucket: Bucket;
  /** Prospects created per day/week inside the period (zero-filled). */
  prospectsByPeriod: BucketPoint[];
  /** Current stage of every prospect in scope. */
  distributionByStage: StageSlice[];
  /** Current counts by semantic category in funnel order. */
  funnel: FunnelStep[];
  /** Current prospects in a `not_interested` stage. */
  lost: number;
  /** Prospects created in the period per assigned seller. */
  prospectsBySeller: SellerPoint[];
  /** Prospects converted in the period per assigned seller. */
  salesBySeller: SellerPoint[];
  /** Prospects converted per day/week inside the period (zero-filled). */
  salesByPeriod: BucketPoint[];
  /** Only for actors with `dashboard:compare_branches`; otherwise null (never an empty leak). */
  branchComparison: BranchPoint[] | null;
};

const UNASSIGNED_LABEL = "Sin vendedor";

const countInt = sql<number>`count(*)::int`;

/** Dates inside raw sql templates must be serialized explicitly (no column mapper applies). */
function inRange(col: PgColumn, range: DashboardFilters["range"]): SQL {
  return sql`${col} >= ${range.from.toISOString()}::timestamptz and ${col} <= ${range.to.toISOString()}::timestamptz`;
}

/** `to_char(date_trunc(bucket, col AT TIME ZONE tz), 'YYYY-MM-DD')` — same key as `bucketKey()`. */
export function bucketExpr(col: PgColumn, bucket: Bucket, tz: string): SQL<string> {
  return sql<string>`to_char(date_trunc(${sql.raw(`'${bucket}'`)}, ${col} at time zone ${tz}::text), 'YYYY-MM-DD')`;
}

async function countByBucket(
  where: SQL,
  col: PgColumn,
  bucket: Bucket,
  keys: string[],
  tz: string,
  range: DashboardFilters["range"],
): Promise<BucketPoint[]> {
  const rows = await db
    .select({ bucket: bucketExpr(col, bucket, tz), count: countInt })
    .from(prospects)
    .where(and(where, inRange(col, range)))
    .groupBy(sql`1`);
  return fillBuckets(keys, rows);
}

async function stageDistribution(where: SQL): Promise<StageSlice[]> {
  return db
    .select({
      stageId: pipelineStages.id,
      name: pipelineStages.name,
      color: stageColorSql(pipelineStages.category),
      category: pipelineStages.category,
      count: countInt,
    })
    .from(prospects)
    .innerJoin(
      pipelineStages,
      and(
        eq(pipelineStages.id, prospects.stageId),
        eq(pipelineStages.tenantId, prospects.tenantId),
      ),
    )
    .where(where)
    .groupBy(
      pipelineStages.id,
      pipelineStages.name,
      pipelineStages.category,
      pipelineStages.sortOrder,
    )
    .orderBy(asc(pipelineStages.sortOrder), asc(pipelineStages.name));
}

/** Funnel steps from the stage distribution (category totals) — one query serves both charts. */
function buildFunnel(slices: StageSlice[]): { funnel: FunnelStep[]; lost: number } {
  const totals = new Map<PipelineStageCategory, number>();
  for (const s of slices) totals.set(s.category, (totals.get(s.category) ?? 0) + s.count);
  return {
    funnel: FUNNEL_CATEGORIES.map((category) => ({
      category,
      label: STAGE_CATEGORY_LABELS[category],
      count: totals.get(category) ?? 0,
    })),
    lost: totals.get("not_interested") ?? 0,
  };
}

async function perSeller(
  where: SQL,
  range: DashboardFilters["range"],
): Promise<{ prospectsBySeller: SellerPoint[]; salesBySeller: SellerPoint[] }> {
  const rows = await db
    .select({
      userId: prospects.assignedUserId,
      name: users.name,
      newCount: sql<number>`count(*) filter (where ${inRange(prospects.createdAt, range)})::int`,
      convertedCount: sql<number>`count(*) filter (where ${inRange(prospects.convertedAt, range)})::int`,
    })
    .from(prospects)
    .leftJoin(users, eq(users.id, prospects.assignedUserId))
    .where(
      and(where, or(inRange(prospects.createdAt, range), inRange(prospects.convertedAt, range))),
    )
    .groupBy(prospects.assignedUserId, users.name);

  const toPoints = (key: "newCount" | "convertedCount"): SellerPoint[] =>
    rows
      .filter((r) => r[key] > 0)
      .map((r) => ({ userId: r.userId, name: r.name ?? UNASSIGNED_LABEL, count: r[key] }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  return { prospectsBySeller: toPoints("newCount"), salesBySeller: toPoints("convertedCount") };
}

async function branchComparison(
  ctx: TenantContext,
  filters: DashboardFilters,
): Promise<BranchPoint[]> {
  // Comparing branches ignores the branch filter by definition (other filters still apply).
  const where = prospectScopeWhere(ctx, { ...filters, branchId: null });
  const { range } = filters;

  const prospectAgg = db
    .select({
      branchId: prospects.branchId,
      openCount: sql<number>`count(*) filter (where ${isOpenLead})::int`.as("open_count"),
      newCount: sql<number>`count(*) filter (where ${inRange(prospects.createdAt, range)})::int`.as(
        "new_count",
      ),
      convertedCount:
        sql<number>`count(*) filter (where ${inRange(prospects.convertedAt, range)})::int`.as(
          "converted_count",
        ),
    })
    .from(prospects)
    .where(where)
    .groupBy(prospects.branchId)
    .as("pa");

  const followUpAgg = db
    .select({
      branchId: prospects.branchId,
      pending: sql<number>`count(*)::int`.as("pending_count"),
    })
    .from(followUps)
    .innerJoin(
      prospects,
      and(eq(prospects.id, followUps.prospectId), eq(prospects.tenantId, followUps.tenantId)),
    )
    .where(
      and(
        where,
        eq(followUps.tenantId, ctx.tenantId),
        eq(followUps.status, "pending"),
        sql`${followUps.dueAt} <= ${range.to.toISOString()}::timestamptz`,
      ),
    )
    .groupBy(prospects.branchId)
    .as("fa");

  const rows = await db
    .select({
      branchId: branches.id,
      name: branches.name,
      openCount: sql<number>`coalesce(${prospectAgg.openCount}, 0)`,
      newCount: sql<number>`coalesce(${prospectAgg.newCount}, 0)`,
      convertedCount: sql<number>`coalesce(${prospectAgg.convertedCount}, 0)`,
      pendingFollowUps: sql<number>`coalesce(${followUpAgg.pending}, 0)`,
    })
    .from(branches)
    .leftJoin(prospectAgg, eq(prospectAgg.branchId, branches.id))
    .leftJoin(followUpAgg, eq(followUpAgg.branchId, branches.id))
    .where(and(eq(branches.tenantId, ctx.tenantId), eq(branches.isActive, true)))
    .orderBy(desc(sql`coalesce(${prospectAgg.newCount}, 0)`), asc(branches.name));

  return rows;
}

/**
 * All chart series for the dashboard. Every series starts from `prospectScopeWhere`
 * (scopeCondition + filters). Roles that may not compare branches get `branchComparison: null`.
 * Sellers only render series 1–3, but the queries are cheap and share the same scope.
 */
export async function getDashboardCharts(
  ctx: TenantContext,
  filters: DashboardFilters,
  opts: { includeSellerSeries?: boolean } = {},
): Promise<DashboardCharts> {
  const where = prospectScopeWhere(ctx, filters);
  const { range } = filters;
  const tz = bucketTimeZone(ctx);
  const bucket = chooseBucket(range);
  const keys = enumerateBuckets(range, bucket, tz);
  const includeSellers = opts.includeSellerSeries ?? true;
  const compare = can(ctx, "dashboard:compare_branches");

  const [prospectsByPeriod, slices, sellers, salesByPeriod, byBranch] = await Promise.all([
    countByBucket(where, prospects.createdAt, bucket, keys, tz, range),
    stageDistribution(where),
    includeSellers ? perSeller(where, range) : null,
    includeSellers ? countByBucket(where, prospects.convertedAt, bucket, keys, tz, range) : null,
    compare ? branchComparison(ctx, filters) : null,
  ]);

  const { funnel, lost } = buildFunnel(slices);

  return {
    bucket,
    prospectsByPeriod,
    distributionByStage: slices.filter((s) => s.count > 0),
    funnel,
    lost,
    prospectsBySeller: sellers?.prospectsBySeller ?? [],
    salesBySeller: sellers?.salesBySeller ?? [],
    salesByPeriod: salesByPeriod ?? [],
    branchComparison: byBranch,
  };
}
