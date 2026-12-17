import "server-only";

import { and, asc, eq, lte, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { followUps } from "@/db/schema/follow-ups";
import { prospects } from "@/db/schema/prospects";
import { agendaBounds, bucketFor } from "@/features/follow-ups/services/bucket-follow-ups";
import type { TenantContext } from "@/lib/tenant/types";
import { fullName } from "@/lib/utils/format";
import { tenantTimeZone } from "@/lib/utils/time-zone";

import type { DashboardFilters } from "../schemas/dashboard-filters-schema";
import { prospectScopeWhere } from "./shared";

export type TodayFollowUp = {
  id: string;
  title: string;
  /** ISO string (serializable for client components). */
  dueAt: string;
  overdue: boolean;
  prospectId: string;
  prospectName: string;
};

export type TodayFollowUps = { items: TodayFollowUp[]; overdue: number; today: number };

/**
 * "Hoy": pending follow-ups overdue or due by the end of today (tenant zone), oldest first, top N
 * plus the full counts. Same scope and filters as the "Seguimientos pendientes" KPI
 * (`prospectScopeWhere`) and same buckets as /follow-ups (`agendaBounds` / `bucketFor`): a manager
 * sees the team's, a seller their own.
 */
export async function getTodayFollowUps(
  ctx: TenantContext,
  filters: DashboardFilters,
  limit = 5,
): Promise<TodayFollowUps> {
  const now = new Date();
  const tz = tenantTimeZone(ctx);
  const { overdueBefore, todayEnd } = agendaBounds(now, tz);
  const rows = await db
    .select({
      id: followUps.id,
      title: followUps.title,
      dueAt: followUps.dueAt,
      prospectId: prospects.id,
      firstName: prospects.firstName,
      lastName: prospects.lastName,
      // Window counts see every matching row, not only the top N.
      total: sql<number>`(count(*) over ())::int`,
      overdue: sql<number>`(count(*) filter (where ${followUps.dueAt} < ${overdueBefore.toISOString()}::timestamptz) over ())::int`,
    })
    .from(followUps)
    .innerJoin(
      prospects,
      and(eq(prospects.id, followUps.prospectId), eq(prospects.tenantId, followUps.tenantId)),
    )
    .where(
      and(
        prospectScopeWhere(ctx, filters),
        eq(followUps.tenantId, ctx.tenantId),
        eq(followUps.status, "pending"),
        lte(followUps.dueAt, todayEnd),
      ),
    )
    .orderBy(asc(followUps.dueAt))
    .limit(limit);

  const total = rows[0]?.total ?? 0;
  const overdue = rows[0]?.overdue ?? 0;
  return {
    items: rows.map((r) => ({
      id: r.id,
      title: r.title,
      dueAt: r.dueAt.toISOString(),
      overdue: bucketFor(r.dueAt, now, tz) === "overdue",
      prospectId: r.prospectId,
      prospectName: fullName(r.firstName, r.lastName),
    })),
    overdue,
    today: total - overdue,
  };
}
