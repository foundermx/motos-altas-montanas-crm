import "server-only";

import { and, eq, sql } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/db/client";
import { pipelineStages } from "@/db/schema/catalogs";
import { followUps } from "@/db/schema/follow-ups";
import { prospects } from "@/db/schema/prospects";
import type { TenantContext } from "@/lib/tenant/types";

import { conversionRate } from "../lib/metrics";
import type { DashboardFilters } from "../schemas/dashboard-filters-schema";
import { isOpenLead, prospectScopeWhere } from "./shared";

export type DashboardMetrics = {
  /** Prospects currently visible to the actor (all time). */
  totalProspects: number;
  /** Leads still being worked right now (not sold, not lost). */
  open: number;
  /** Created inside the period. */
  newInPeriod: number;
  /** Current stage category = interested. */
  interested: number;
  /** Current stage category = follow_up. */
  inFollowUp: number;
  /** Current stage category = not_interested. */
  notInterested: number;
  /** `convertedAt` inside the period (sales of the period, whenever the lead was created). */
  converted: number;
  /** Created in the period and already a sale. */
  convertedOfNew: number;
  /** convertedOfNew / newInPeriod × 100 (≤ 100), or null when nothing was created in the period. */
  conversionRate: number | null;
  /** Pending follow-ups due on or before the end of the period (overdue included). */
  pendingFollowUps: number;
  /** Pending follow-ups whose due date is already in the past. */
  overdueFollowUps: number;
};

const count = (filter?: ReturnType<typeof sql>) =>
  filter ? sql<number>`count(*) filter (where ${filter})::int` : sql<number>`count(*)::int`;

/**
 * KPI aggregates in two round trips (prospects + follow-ups). Both start from
 * `scopeCondition` on prospects; follow-ups are scoped through their prospect. Cached per request:
 * the KPI tiles and the conversion gauge stream in separate Suspense boundaries.
 */
export const getDashboardMetrics = cache(async function getDashboardMetrics(
  ctx: TenantContext,
  filters: DashboardFilters,
): Promise<DashboardMetrics> {
  const where = prospectScopeWhere(ctx, filters);
  const { from, to } = filters.range;
  // Dates inside raw sql templates must be serialized explicitly (postgres-js has no column mapper here).
  const inRange = (col: typeof prospects.createdAt | typeof prospects.convertedAt) =>
    sql`${col} >= ${from.toISOString()}::timestamptz and ${col} <= ${to.toISOString()}::timestamptz`;

  const prospectAgg = db
    .select({
      totalProspects: count(),
      open: count(isOpenLead),
      newInPeriod: count(inRange(prospects.createdAt)),
      interested: count(sql`${pipelineStages.category} = 'interested'`),
      inFollowUp: count(sql`${pipelineStages.category} = 'follow_up'`),
      notInterested: count(sql`${pipelineStages.category} = 'not_interested'`),
      converted: count(inRange(prospects.convertedAt)),
      convertedOfNew: count(
        sql`${inRange(prospects.createdAt)} and ${prospects.convertedAt} is not null`,
      ),
    })
    .from(prospects)
    .innerJoin(
      pipelineStages,
      and(
        eq(pipelineStages.id, prospects.stageId),
        eq(pipelineStages.tenantId, prospects.tenantId),
      ),
    )
    .where(where);

  const followUpAgg = db
    .select({
      pendingFollowUps: count(sql`${followUps.dueAt} <= ${to.toISOString()}::timestamptz`),
      overdueFollowUps: count(sql`${followUps.dueAt} < now()`),
    })
    .from(followUps)
    .innerJoin(
      prospects,
      and(eq(prospects.id, followUps.prospectId), eq(prospects.tenantId, followUps.tenantId)),
    )
    .where(and(where, eq(followUps.tenantId, ctx.tenantId), eq(followUps.status, "pending")));

  const [[p], [f]] = await Promise.all([prospectAgg, followUpAgg]);

  const newInPeriod = p?.newInPeriod ?? 0;
  const converted = p?.converted ?? 0;
  const convertedOfNew = p?.convertedOfNew ?? 0;
  return {
    totalProspects: p?.totalProspects ?? 0,
    open: p?.open ?? 0,
    newInPeriod,
    interested: p?.interested ?? 0,
    inFollowUp: p?.inFollowUp ?? 0,
    notInterested: p?.notInterested ?? 0,
    converted,
    convertedOfNew,
    conversionRate: conversionRate(convertedOfNew, newInPeriod),
    pendingFollowUps: f?.pendingFollowUps ?? 0,
    overdueFollowUps: f?.overdueFollowUps ?? 0,
  };
});
