import "server-only";

import { and, desc, eq, isNotNull, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

import { db } from "@/db/client";
import { activityLogs } from "@/db/schema/activity-logs";
import { users } from "@/db/schema/auth";
import { branches } from "@/db/schema/branches";
import { followUps } from "@/db/schema/follow-ups";
import { prospects, type LeadTemperature } from "@/db/schema/prospects";
import { overdueCutoff } from "@/features/follow-ups/queries/count-overdue-follow-ups";
import type { UserOption } from "@/features/users/queries/get-assignable-users";
import { getDataScope, scopeCondition } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";

import { conversionRate } from "../lib/metrics";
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
  /** Only when the actor sees more than one branch. */
  branchName: string | null;
  /** Open leads assigned right now (not limited to the period). */
  open: number;
  /** Pending follow-ups past due right now. */
  overdue: number;
  /** % of follow-ups done by their due time; overdue ones count against. `null` = none yet. */
  onTimeRate: number | null;
  /** Converted in the period. */
  sales: number;
  /** Of the leads created in the period, % already sold (same formula as the KPI). */
  conversionRate: number | null;
};

export type SellerPerformance = {
  rows: SellerPerformanceRow[];
  /**
   * What no listed seller holds: leads without a seller, or still in the name of a manager or of
   * someone who left. With it the table adds up to the KPIs; `null` when it is all zero.
   */
  others: Omit<SellerPerformanceRow, "userId" | "branchName"> | null;
};

type LeadAgg = { open: number; created: number; createdSold: number; sales: number };
type TaskAgg = { done: number; onTime: number; overdue: number };

function scoreOf(l: LeadAgg | undefined, t: TaskAgg | undefined) {
  return {
    open: l?.open ?? 0,
    overdue: t?.overdue ?? 0,
    onTimeRate: conversionRate(t?.onTime ?? 0, (t?.done ?? 0) + (t?.overdue ?? 0)),
    sales: l?.sales ?? 0,
    conversionRate: conversionRate(l?.createdSold ?? 0, l?.created ?? 0),
  };
}

function sumRows<K extends string>(rows: readonly Record<K, number>[], keys: readonly K[]) {
  return Object.fromEntries(keys.map((k) => [k, rows.reduce((a, r) => a + r[k], 0)])) as Record<
    K,
    number
  >;
}

/**
 * Scorecard of the team: every seller in `sellers` (already scoped) gets a row, with or without
 * activity, plus `others` for what is in nobody's (listed) name. Numbers come from prospects and
 * follow-ups inside the actor's scope and filters.
 */
export async function getSellerPerformance(
  ctx: TenantContext,
  filters: DashboardFilters,
  sellers: readonly UserOption[],
): Promise<SellerPerformance> {
  const { range } = filters;
  const completed = sql`${followUps.status} = 'completed' and ${inRange(followUps.completedAt, range)}`;
  const [leads, tasks, branchNames] = await Promise.all([
    db
      .select({
        userId: prospects.assignedUserId,
        open: sql<number>`count(*) filter (where ${isOpenLead})::int`,
        created: sql<number>`count(*) filter (where ${inRange(prospects.createdAt, range)})::int`,
        createdSold: sql<number>`count(*) filter (where ${inRange(prospects.createdAt, range)} and ${prospects.convertedAt} is not null)::int`,
        sales: sql<number>`count(*) filter (where ${inRange(prospects.convertedAt, range)})::int`,
      })
      .from(prospects)
      .where(prospectScopeWhere(ctx, filters))
      .groupBy(prospects.assignedUserId),
    db
      .select({
        userId: followUps.assignedUserId,
        done: sql<number>`count(*) filter (where ${completed})::int`,
        onTime: sql<number>`count(*) filter (where ${completed} and ${followUps.completedAt} <= ${followUps.dueAt})::int`,
        overdue: sql<number>`count(*) filter (where ${followUps.status} = 'pending' and ${followUps.dueAt} < ${overdueCutoff(ctx).toISOString()}::timestamptz)::int`,
      })
      .from(followUps)
      .innerJoin(
        prospects,
        and(eq(prospects.id, followUps.prospectId), eq(prospects.tenantId, followUps.tenantId)),
      )
      .where(and(eq(followUps.tenantId, ctx.tenantId), prospectScopeWhere(ctx, filters)))
      .groupBy(followUps.assignedUserId),
    getDataScope(ctx).kind === "tenant"
      ? db
          .select({ id: branches.id, name: branches.name })
          .from(branches)
          .where(eq(branches.tenantId, ctx.tenantId))
      : Promise.resolve([]),
  ]);
  const leadsOf = new Map(leads.map((r) => [r.userId, r]));
  const tasksOf = new Map(tasks.map((r) => [r.userId, r]));
  const branchOf = new Map(branchNames.map((b) => [b.id, b.name]));

  const listed = sellers.filter(
    (u) =>
      (!filters.assignedUserId || u.id === filters.assignedUserId) &&
      (!filters.branchId || u.branchId === filters.branchId),
  );
  const listedIds = new Set(listed.map((u) => u.id));
  const rest = scoreOf(
    sumRows(
      leads.filter((r) => !r.userId || !listedIds.has(r.userId)),
      ["open", "created", "createdSold", "sales"],
    ),
    sumRows(
      tasks.filter((r) => !listedIds.has(r.userId)),
      ["done", "onTime", "overdue"],
    ),
  );

  return {
    rows: listed.map((u) => ({
      userId: u.id,
      name: u.name,
      branchName: branchOf.get(u.branchId ?? "") ?? null,
      ...scoreOf(leadsOf.get(u.id), tasksOf.get(u.id)),
    })),
    others:
      rest.open + rest.overdue + rest.sales > 0 ? { name: "Sin vendedor activo", ...rest } : null,
  };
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
