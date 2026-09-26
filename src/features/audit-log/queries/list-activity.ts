import "server-only";

import {
  and,
  count,
  countDistinct,
  desc,
  eq,
  gte,
  ilike,
  isNull,
  lte,
  sql,
  type SQL,
} from "drizzle-orm";
import { endOfDay, parseISO, startOfDay } from "date-fns";

import { db } from "@/db/client";
import { activityLogs, type ActivityChanges } from "@/db/schema/activity-logs";
import { users } from "@/db/schema/auth";
import { branches } from "@/db/schema/branches";
import type { ActivityEntityType } from "@/lib/audit/record-activity";
import { AppError } from "@/lib/errors/app-error";
import { assertCan } from "@/lib/permissions/can";
import { getDataScope } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";
import { resolvePeriod } from "@/lib/utils/date-range";
import { tenantTimeZone } from "@/lib/utils/time-zone";

import {
  ACTIVITY_PAGE_SIZE,
  SYSTEM_ACTOR,
  type ActivityFilters,
} from "../schemas/activity-filters-schema";

export type ActivityListItem = {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  entityLabel: string | null;
  branchId: string | null;
  branchName: string | null;
  changes: ActivityChanges | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
  actor: { id: string; name: string; image: string | null } | null;
};

export type ActivityListResult = {
  items: ActivityListItem[];
  total: number;
  page: number;
  pageSize: number;
};

/**
 * Visibility of audit rows. `activity_logs` has no assignee, so the generic `scopeCondition`
 * does not apply; the rule mirrors it:
 *  - tenant scope (admin / general_manager): every row of the tenant
 *  - branch scope (branch_manager): rows tagged with their branch — rows without `branchId`
 *    (tenant-level events) are hidden
 *  - own scope (seller): no `activity_log:view`; rejected before reaching here
 */
function activityScopeCondition(ctx: TenantContext): SQL {
  assertCan(ctx, "activity_log:view");
  const scope = getDataScope(ctx);
  switch (scope.kind) {
    case "tenant":
      return eq(activityLogs.tenantId, scope.tenantId);
    case "branch":
      return and(
        eq(activityLogs.tenantId, scope.tenantId),
        eq(activityLogs.branchId, scope.branchId),
      )!;
    case "own":
      throw AppError.forbidden();
  }
}

const SELECT_COLUMNS = {
  id: activityLogs.id,
  action: activityLogs.action,
  entityType: activityLogs.entityType,
  entityId: activityLogs.entityId,
  entityLabel: activityLogs.entityLabel,
  branchId: activityLogs.branchId,
  branchName: branches.name,
  changes: activityLogs.changes,
  metadata: activityLogs.metadata,
  createdAt: activityLogs.createdAt,
  actorId: users.id,
  actorName: users.name,
  actorImage: users.image,
};

function baseSelect() {
  return db
    .select(SELECT_COLUMNS)
    .from(activityLogs)
    .leftJoin(users, eq(users.id, activityLogs.actorUserId))
    .leftJoin(branches, eq(branches.id, activityLogs.branchId));
}

type RawRow = Awaited<ReturnType<typeof baseSelect>>[number];

function toItem(r: RawRow): ActivityListItem {
  return {
    id: r.id,
    action: r.action,
    entityType: r.entityType,
    entityId: r.entityId,
    entityLabel: r.entityLabel,
    branchId: r.branchId,
    branchName: r.branchName,
    changes: r.changes,
    metadata: r.metadata,
    createdAt: r.createdAt,
    actor:
      r.actorId && r.actorName ? { id: r.actorId, name: r.actorName, image: r.actorImage } : null,
  };
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (m) => `\\${m}`);
}

/** Paginated, filtered activity log within the actor's scope (newest first). */
export async function listActivity(
  ctx: TenantContext,
  filters: ActivityFilters & { pageSize?: number },
): Promise<ActivityListResult> {
  const conditions: (SQL | undefined)[] = [activityScopeCondition(ctx)];

  if (filters.entityType) conditions.push(eq(activityLogs.entityType, filters.entityType));
  if (filters.action) conditions.push(eq(activityLogs.action, filters.action));
  if (filters.actorUserId === SYSTEM_ACTOR) conditions.push(isNull(activityLogs.actorUserId));
  else if (filters.actorUserId) conditions.push(eq(activityLogs.actorUserId, filters.actorUserId));
  if (filters.from)
    conditions.push(gte(activityLogs.createdAt, startOfDay(parseISO(filters.from))));
  if (filters.to) conditions.push(lte(activityLogs.createdAt, endOfDay(parseISO(filters.to))));
  if (filters.q) conditions.push(ilike(activityLogs.entityLabel, `%${escapeLike(filters.q)}%`));

  const where = and(...conditions);
  const pageSize = filters.pageSize ?? ACTIVITY_PAGE_SIZE;
  const page = filters.page;

  const [rows, [countRow]] = await Promise.all([
    baseSelect()
      .where(where)
      .orderBy(desc(activityLogs.createdAt), desc(activityLogs.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(activityLogs)
      .where(where),
  ]);

  return { items: rows.map(toItem), total: countRow?.count ?? 0, page, pageSize };
}

export type ActivityStats = { total: number; actors: number; entityTypes: number; today: number };

/** Summary counters for the page header: same scope as `listActivity`, list filters ignored. */
export async function getActivityStats(ctx: TenantContext): Promise<ActivityStats> {
  const today = resolvePeriod("today", undefined, new Date(), tenantTimeZone(ctx));
  const [row] = await db
    .select({
      total: count(),
      actors: countDistinct(activityLogs.actorUserId),
      entityTypes: countDistinct(activityLogs.entityType),
      today: sql<number>`(count(*) filter (where ${activityLogs.createdAt} >= ${today.from.toISOString()}::timestamptz))::int`,
    })
    .from(activityLogs)
    .where(activityScopeCondition(ctx));
  return row ?? { total: 0, actors: 0, entityTypes: 0, today: 0 };
}

/**
 * Latest activity entries for ONE entity (for detail pages / timelines), newest first.
 *
 * Scope is enforced exactly like `listActivity` (tenant for tenant-wide roles, own branch for
 * branch managers). The entity itself is NOT re-validated here: callers embedding this in a
 * detail page must have loaded the entity through its scoped loader first — for prospects that
 * means `getProspectOrThrow(ctx, id)` (which throws NOT_FOUND for out-of-scope ids) — so a
 * seller-visible page never reveals entries of records outside the caller's scope.
 */
export async function getEntityActivity(
  ctx: TenantContext,
  entityType: ActivityEntityType,
  entityId: string,
  limit = 20,
): Promise<ActivityListItem[]> {
  const rows = await baseSelect()
    .where(
      and(
        activityScopeCondition(ctx),
        eq(activityLogs.entityType, entityType),
        eq(activityLogs.entityId, entityId),
      ),
    )
    .orderBy(desc(activityLogs.createdAt), desc(activityLogs.id))
    .limit(Math.min(Math.max(limit, 1), 100));
  return rows.map(toItem);
}
