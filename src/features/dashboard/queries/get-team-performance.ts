import "server-only";

import { and, desc, eq, isNotNull, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

import { db } from "@/db/client";
import { activityLogs } from "@/db/schema/activity-logs";
import { users } from "@/db/schema/auth";
import { branches } from "@/db/schema/branches";
import { followUps } from "@/db/schema/follow-ups";
import { memberships } from "@/db/schema/memberships";
import { prospects, type LeadTemperature } from "@/db/schema/prospects";
import { overdueCutoff } from "@/features/follow-ups/queries/count-overdue-follow-ups";
import { scopeCondition } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";

import type { DashboardFilters } from "../schemas/dashboard-filters-schema";
import { isOpenLead, prospectScopeWhere } from "./shared";

function inRange(col: PgColumn | SQL, range: DashboardFilters["range"]): SQL {
  return sql`${col} >= ${range.from.toISOString()}::timestamptz and ${col} <= ${range.to.toISOString()}::timestamptz`;
}

/** Scope over every prospect (live AND deleted) narrowed by the dashboard filters. */
function anyProspectWhere(ctx: TenantContext, filters: DashboardFilters): SQL {
  return and(
    scopeCondition(ctx, {
      tenantId: prospects.tenantId,
      branchId: prospects.branchId,
      assignedUserId: prospects.assignedUserId,
    }),
    filters.branchId ? eq(prospects.branchId, filters.branchId) : undefined,
    filters.assignedUserId ? eq(prospects.assignedUserId, filters.assignedUserId) : undefined,
  )!;
}

export type TemperatureTransition = { from: LeadTemperature; to: LeadTemperature; count: number };

/**
 * Temperature changes made in the period (from the prospect's permanent change history,
 * `prospect.updated` rows whose diff touches `temperature`).
 */
export async function getTemperatureTransitions(
  ctx: TenantContext,
  filters: DashboardFilters,
): Promise<TemperatureTransition[]> {
  const from = sql<LeadTemperature>`${activityLogs.changes}->'temperature'->>'from'`;
  const to = sql<LeadTemperature>`${activityLogs.changes}->'temperature'->>'to'`;
  const rows = await db
    .select({ from, to, count: sql<number>`count(*)::int` })
    .from(activityLogs)
    .innerJoin(
      prospects,
      and(
        eq(prospects.tenantId, activityLogs.tenantId),
        sql`${prospects.id}::text = ${activityLogs.entityId}`,
      ),
    )
    .where(
      and(
        eq(activityLogs.tenantId, ctx.tenantId),
        eq(activityLogs.action, "prospect.updated"),
        sql`${activityLogs.changes} ? 'temperature'`,
        inRange(activityLogs.createdAt, filters.range),
        anyProspectWhere(ctx, filters),
      ),
    )
    .groupBy(sql`1`, sql`2`)
    .orderBy(desc(sql`3`));
  return rows.filter((r) => r.from && r.to);
}

export type SellerPerformanceRow = {
  userId: string;
  name: string;
  branchName: string | null;
  /** Open leads assigned right now (not limited to the period). */
  open: number;
  created: number;
  converted: number;
  cancelled: number;
  completedFollowUps: number;
  overdueFollowUps: number;
};

/** Monthly (or any period) scorecard per responsible member, within the actor's scope. */
export async function getSellerPerformance(
  ctx: TenantContext,
  filters: DashboardFilters,
): Promise<SellerPerformanceRow[]> {
  const { range } = filters;
  const prospectAgg = db
    .select({
      userId: prospects.assignedUserId,
      open: sql<number>`count(*) filter (where ${isOpenLead})::int`.as("open"),
      created: sql<number>`count(*) filter (where ${inRange(prospects.createdAt, range)})::int`.as(
        "created",
      ),
      converted:
        sql<number>`count(*) filter (where ${inRange(prospects.convertedAt, range)})::int`.as(
          "converted",
        ),
      cancelled: sql<number>`count(*) filter (where ${inRange(prospects.lostAt, range)})::int`.as(
        "cancelled",
      ),
    })
    .from(prospects)
    .where(and(anyProspectWhere(ctx, filters), isNotNull(prospects.assignedUserId)))
    .groupBy(prospects.assignedUserId)
    .as("pa");

  const followUpAgg = db
    .select({
      userId: followUps.assignedUserId,
      completed:
        sql<number>`count(*) filter (where ${followUps.status} = 'completed' and ${inRange(followUps.completedAt, range)})::int`.as(
          "completed",
        ),
      overdue:
        sql<number>`count(*) filter (where ${followUps.status} = 'pending' and ${followUps.dueAt} < ${overdueCutoff(ctx).toISOString()}::timestamptz)::int`.as(
          "overdue",
        ),
    })
    .from(followUps)
    .innerJoin(
      prospects,
      and(eq(prospects.id, followUps.prospectId), eq(prospects.tenantId, followUps.tenantId)),
    )
    .where(and(eq(followUps.tenantId, ctx.tenantId), prospectScopeWhere(ctx, filters)))
    .groupBy(followUps.assignedUserId)
    .as("fa");

  const rows = await db
    .select({
      userId: users.id,
      name: users.name,
      open: sql<number>`coalesce(${prospectAgg.open}, 0)`,
      created: sql<number>`coalesce(${prospectAgg.created}, 0)`,
      converted: sql<number>`coalesce(${prospectAgg.converted}, 0)`,
      cancelled: sql<number>`coalesce(${prospectAgg.cancelled}, 0)`,
      completedFollowUps: sql<number>`coalesce(${followUpAgg.completed}, 0)`,
      overdueFollowUps: sql<number>`coalesce(${followUpAgg.overdue}, 0)`,
      branchName: branches.name,
    })
    .from(prospectAgg)
    .fullJoin(followUpAgg, eq(followUpAgg.userId, prospectAgg.userId))
    .innerJoin(users, sql`${users.id} = coalesce(${prospectAgg.userId}, ${followUpAgg.userId})`)
    .leftJoin(
      memberships,
      and(eq(memberships.tenantId, ctx.tenantId), eq(memberships.userId, users.id)),
    )
    .leftJoin(branches, eq(branches.id, memberships.branchId));

  return rows
    .filter(
      (r) =>
        r.open + r.created + r.converted + r.cancelled + r.completedFollowUps + r.overdueFollowUps >
        0,
    )
    .sort(
      (a, b) => b.converted - a.converted || b.created - a.created || a.name.localeCompare(b.name),
    );
}

export type CancellationItem = {
  id: string;
  folio: number;
  name: string;
  sellerName: string | null;
  reason: string;
  lostAt: Date;
};

/** Leads cancelled in the period with their mandatory reason (to spot bad handling / fake leads). */
export async function getRecentCancellations(
  ctx: TenantContext,
  filters: DashboardFilters,
  limit = 8,
): Promise<CancellationItem[]> {
  const rows = await db
    .select({
      id: prospects.id,
      folio: prospects.folio,
      name: sql<string>`concat_ws(' ', ${prospects.firstName}, ${prospects.lastName})`,
      sellerName: users.name,
      reason: prospects.lostReason,
      lostAt: prospects.lostAt,
    })
    .from(prospects)
    .leftJoin(users, eq(users.id, prospects.assignedUserId))
    .where(
      and(
        prospectScopeWhere(ctx, filters),
        isNotNull(prospects.lostReason),
        inRange(prospects.lostAt, filters.range),
      ),
    )
    .orderBy(desc(prospects.lostAt))
    .limit(limit);
  return rows.flatMap((r) =>
    r.reason && r.lostAt ? [{ ...r, reason: r.reason, lostAt: r.lostAt }] : [],
  );
}
