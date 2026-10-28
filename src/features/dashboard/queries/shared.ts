import "server-only";

import { and, eq, sql, type SQL } from "drizzle-orm";

import { pipelineStages } from "@/db/schema/catalogs";
import { prospects } from "@/db/schema/prospects";
import { scopeCondition } from "@/lib/permissions/scope";
import { tenantTimeZone } from "@/lib/utils/time-zone";
import type { TenantContext } from "@/lib/tenant/types";

import type { DashboardFilters } from "../schemas/dashboard-filters-schema";

/**
 * Base WHERE for every dashboard query: the actor's scope (tenant / branch / own + soft delete)
 * from `scopeCondition`, narrowed by the already-resolved filters. Role logic lives ONLY in
 * `scopeCondition`; filters here can never widen what the actor may see.
 */
export function prospectScopeWhere(ctx: TenantContext, filters: DashboardFilters): SQL {
  const parts: (SQL | undefined)[] = [
    scopeCondition(ctx, {
      tenantId: prospects.tenantId,
      branchId: prospects.branchId,
      assignedUserId: prospects.assignedUserId,
      deletedAt: prospects.deletedAt,
    }),
    filters.branchId ? eq(prospects.branchId, filters.branchId) : undefined,
    filters.assignedUserId ? eq(prospects.assignedUserId, filters.assignedUserId) : undefined,
  ];
  return and(...parts)!;
}

/**
 * Time zone used to bucket timestamps by calendar day/week. Matches `resolvePeriod`, which
 * computes range boundaries with the server's local time, so SQL buckets and JS buckets agree.
 */
export function bucketTimeZone(ctx: TenantContext): string {
  return tenantTimeZone(ctx);
}

/**
 * A lead still being worked: not deleted and not in a closed stage (converted / cancelled).
 * Used for "how many leads each seller / branch has right now", independent of the period.
 */
export const isOpenLead = sql`(${prospects.deletedAt} is null and ${prospects.stageId} in (
  select ${pipelineStages.id} from ${pipelineStages}
  where ${pipelineStages.category} not in ('converted', 'not_interested')
))`;
