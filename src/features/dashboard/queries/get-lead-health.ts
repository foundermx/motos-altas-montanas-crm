import "server-only";

import { startOfMonth, subMonths } from "date-fns";
import { and, eq, isNotNull, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { prospects, type LeadTemperature } from "@/db/schema/prospects";
import { TEMPERATURES } from "@/features/prospects/prospect-labels";
import { scopeCondition } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";
import { inZone } from "@/lib/utils/time-zone";

import type { DashboardFilters } from "../schemas/dashboard-filters-schema";
import { bucketTimeZone, isOpenLead, prospectScopeWhere } from "./shared";
import { bucketKey } from "../lib/buckets";

export type DeletedMonthPoint = { month: string; manual: number; inactivity: number };
export type TemperaturePoint = { temperature: LeadTemperature; count: number };

const MONTHS = 12;

/**
 * Soft-deleted prospects per month (tenant time zone), split by reason, for the last 12 months.
 * Same scope as the rest of the dashboard but over DELETED rows (scopeCondition without the
 * soft-delete column) and the branch/seller filters; the period filter does not apply — this is
 * a fixed monthly report.
 */
export async function getDeletedByMonth(
  ctx: TenantContext,
  filters: DashboardFilters,
  now = new Date(),
): Promise<DeletedMonthPoint[]> {
  const tz = bucketTimeZone(ctx);
  const firstMonth = startOfMonth(subMonths(inZone(now, tz), MONTHS - 1));
  const month = sql<string>`to_char(date_trunc('month', ${prospects.deletedAt} at time zone ${tz}::text), 'YYYY-MM-DD')`;

  const rows = await db
    .select({
      month,
      manual: sql<number>`count(*) filter (where ${prospects.deletionReason} = 'manual')::int`,
      inactivity: sql<number>`count(*) filter (where ${prospects.deletionReason} = 'inactivity')::int`,
    })
    .from(prospects)
    .where(
      and(
        scopeCondition(ctx, {
          tenantId: prospects.tenantId,
          branchId: prospects.branchId,
          assignedUserId: prospects.assignedUserId,
        }),
        isNotNull(prospects.deletedAt),
        sql`${prospects.deletedAt} >= ${firstMonth.toISOString()}::timestamptz`,
        filters.branchId ? eq(prospects.branchId, filters.branchId) : undefined,
        filters.assignedUserId ? eq(prospects.assignedUserId, filters.assignedUserId) : undefined,
      ),
    )
    .groupBy(sql`1`);

  const byMonth = new Map(rows.map((r) => [r.month, r]));
  return Array.from({ length: MONTHS }, (_, i) => {
    const key = bucketKey(startOfMonth(subMonths(inZone(now, tz), MONTHS - 1 - i)));
    const r = byMonth.get(key);
    return { month: key, manual: r?.manual ?? 0, inactivity: r?.inactivity ?? 0 };
  });
}

/**
 * Current temperature of the OPEN leads in scope: same base as the "Activos" KPI, so the bars add up
 * to it. Filters narrow; the period does not apply.
 */
export async function getTemperatureDistribution(
  ctx: TenantContext,
  filters: DashboardFilters,
): Promise<TemperaturePoint[]> {
  const rows = await db
    .select({ temperature: prospects.temperature, count: sql<number>`count(*)::int` })
    .from(prospects)
    .where(and(prospectScopeWhere(ctx, filters), isOpenLead))
    .groupBy(prospects.temperature);
  const counts = new Map(rows.map((r) => [r.temperature, r.count]));
  return TEMPERATURES.map((temperature) => ({ temperature, count: counts.get(temperature) ?? 0 }));
}
