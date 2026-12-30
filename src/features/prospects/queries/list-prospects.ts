import "server-only";

import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gte,
  ilike,
  isNull,
  lte,
  or,
  sql,
  type SQL,
} from "drizzle-orm";

import { db } from "@/db/client";
import { activityLogs } from "@/db/schema/activity-logs";
import { users } from "@/db/schema/auth";
import { branches } from "@/db/schema/branches";
import { pipelineStages, type PipelineStageCategory } from "@/db/schema/catalogs";
import { followUps } from "@/db/schema/follow-ups";
import { products } from "@/db/schema/products";
import { prospectProducts, prospects, type LeadTemperature } from "@/db/schema/prospects";
import { stageColorSql } from "@/features/catalogs/stage-color";
import { getSellerOptions } from "@/features/users/queries/get-assignable-users";
import { isOpenLead } from "@/features/dashboard/queries/shared";
import { resolveBranchFilter, scopeCondition } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";
import { resolvePeriod, type DateRange } from "@/lib/utils/date-range";
import { tenantTimeZone } from "@/lib/utils/time-zone";

import {
  UNASSIGNED,
  type ProspectFilters,
  type ProspectSortField,
} from "../schemas/prospect-filters-schema";
import { UNTOUCHED_DAYS } from "../services/untouched";
import { productSummarySql } from "./product-summary";

export type ProspectListItem = {
  id: string;
  folio: number;
  temperature: LeadTemperature;
  firstName: string;
  lastName: string | null;
  phone: string | null;
  email: string | null;
  branchId: string;
  branchName: string;
  assignedUserId: string | null;
  assignedUserName: string | null;
  /** Without a seller: who had it before being dismissed. Only read when listing "Sin asignar". */
  previousSellerName: string | null;
  stage: { id: string; name: string; color: string; category: PipelineStageCategory };
  primaryProductName: string | null;
  lastContactAt: Date | null;
  stageChangedAt: Date;
  createdAt: Date;
  /** Follow-ups still pending for this prospect (any assignee). */
  pendingFollowUpCount: number;
  /** Earliest pending follow-up due date (null when none). */
  nextFollowUpAt: Date | null;
  /** True when at least one pending follow-up is past due (evaluated by the database clock). */
  hasOverdueFollowUp: boolean;
};

export type ProspectListResult = {
  items: ProspectListItem[];
  total: number;
  page: number;
  pageSize: number;
};

/** Escapes LIKE wildcards so user text is matched literally. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** Resolves the createdAt range implied by the filters (preset wins; bare from/to = custom). */
export function resolveProspectDateRange(
  filters: ProspectFilters,
  now = new Date(),
  tz?: string,
): DateRange | null {
  if (filters.period)
    return resolvePeriod(filters.period, { from: filters.from, to: filters.to }, now, tz);
  if (filters.from || filters.to)
    return resolvePeriod("custom", { from: filters.from, to: filters.to }, now, tz);
  return null;
}

/**
 * Server-side, scope-enforced prospect listing (M04 + M04D).
 * `scopeCondition` is the base WHERE; every filter only narrows it.
 */
export async function listProspects(
  ctx: TenantContext,
  filters: ProspectFilters,
): Promise<ProspectListResult> {
  const conditions: (SQL | undefined)[] = [
    scopeCondition(ctx, {
      tenantId: prospects.tenantId,
      branchId: prospects.branchId,
      assignedUserId: prospects.assignedUserId,
      deletedAt: prospects.deletedAt,
    }),
  ];

  // Branch filter can never widen the actor's scope.
  if (filters.branchId) {
    const effectiveBranchId = resolveBranchFilter(ctx, filters.branchId);
    if (effectiveBranchId) conditions.push(eq(prospects.branchId, effectiveBranchId));
  }

  // Seller filter is honored only for members the actor may see; otherwise silently ignored.
  // "Sin asignar" only narrows the scope too: a seller's scope has no lead without a seller.
  if (filters.assignedUserId === UNASSIGNED) {
    conditions.push(isNull(prospects.assignedUserId));
  } else if (filters.assignedUserId) {
    const visible = await getSellerOptions(ctx);
    if (visible.some((u) => u.id === filters.assignedUserId)) {
      conditions.push(eq(prospects.assignedUserId, filters.assignedUserId));
    }
  }

  if (filters.stageId) conditions.push(eq(prospects.stageId, filters.stageId));

  if (filters.q) {
    const pattern = `%${escapeLike(filters.q)}%`;
    conditions.push(
      or(
        ilike(prospects.firstName, pattern),
        ilike(prospects.lastName, pattern),
        ilike(prospects.phone, pattern),
        ilike(prospects.email, pattern),
        sql`concat_ws(' ', ${prospects.firstName}, ${prospects.lastName}) ilike ${pattern}`,
        // "25" or "#25" also finds lead #25.
        /^#?\d{1,9}$/.test(filters.q)
          ? eq(prospects.folio, Number(filters.q.replace("#", "")))
          : undefined,
      ),
    );
  }

  if (filters.productId) {
    // Any of the lead's motos, not only the principal one.
    conditions.push(
      or(
        eq(prospects.productId, filters.productId),
        exists(
          db
            .select({ one: sql`1` })
            .from(prospectProducts)
            .where(
              and(
                eq(prospectProducts.prospectId, prospects.id),
                eq(prospectProducts.productId, filters.productId),
              ),
            ),
        ),
      ),
    );
  }
  if (filters.temperature) conditions.push(eq(prospects.temperature, filters.temperature));
  if (filters.open) conditions.push(isOpenLead);
  if (filters.untouched) {
    // Never contacted counts from its alta day.
    conditions.push(
      isOpenLead,
      sql`coalesce(${prospects.lastContactAt}, ${prospects.createdAt}) < now() - make_interval(days => ${UNTOUCHED_DAYS}::int)`,
    );
  }

  const range = resolveProspectDateRange(filters, new Date(), tenantTimeZone(ctx));
  if (range) {
    conditions.push(gte(prospects.createdAt, range.from), lte(prospects.createdAt, range.to));
  }

  const where = and(...conditions);

  // Scalar subqueries keep the list a single round-trip (no N+1).
  const pendingFollowUpCount = sql<number>`(
    select count(*)::int from ${followUps}
    where ${followUps.prospectId} = ${prospects.id}
      and ${followUps.tenantId} = ${prospects.tenantId}
      and ${followUps.status} = 'pending'
  )`;
  // A closed lead (sale or lost) has nothing due, whatever old follow-up it still carries.
  const isClosed = sql`${pipelineStages.category} in ('converted', 'not_interested')`;
  const nextFollowUpAt = sql<Date | null>`(
    select min(${followUps.dueAt}) from ${followUps}
    where ${followUps.prospectId} = ${prospects.id}
      and ${followUps.tenantId} = ${prospects.tenantId}
      and ${followUps.status} = 'pending'
      and not ${isClosed}
  )`;

  const hasOverdueFollowUp = sql<boolean>`exists (
    select 1 from ${followUps}
    where ${followUps.prospectId} = ${prospects.id}
      and ${followUps.tenantId} = ${prospects.tenantId}
      and ${followUps.status} = 'pending'
      and ${followUps.dueAt} < now()
      and not ${isClosed}
  )`;

  const previousSellerName =
    filters.assignedUserId === UNASSIGNED
      ? sql<string | null>`(
          select ${activityLogs.changes}->'assignedUser'->>'from' from ${activityLogs}
          where ${activityLogs.tenantId} = ${prospects.tenantId}
            and ${activityLogs.entityType} = 'prospect'
            and ${activityLogs.entityId} = ${prospects.id}::text
            and ${activityLogs.action} = 'prospect.released'
          order by ${activityLogs.createdAt} desc limit 1
        )`
      : sql<string | null>`null`;

  const sortExpressions: Record<ProspectSortField, SQL> = {
    nextFollowUpAt: sql`${nextFollowUpAt}`,
    lastContactAt: sql`${prospects.lastContactAt}`,
    createdAt: sql`${prospects.createdAt}`,
    stageChangedAt: sql`${prospects.stageChangedAt}`,
    name: sql`lower(concat_ws(' ', ${prospects.firstName}, ${prospects.lastName}))`,
    temperature: sql`${prospects.temperature}`,
    stage: sql`${pipelineStages.sortOrder}`,
  };
  // "Never contacted" is the longest without contact: first when the oldest contact goes first.
  const nulls = filters.sort === "lastContactAt" && filters.dir === "asc" ? "first" : "last";
  const orderBy = [
    sql`${sortExpressions[filters.sort]} ${sql.raw(filters.dir)} nulls ${sql.raw(nulls)}`,
    desc(prospects.createdAt),
    asc(prospects.id),
  ];

  const offset = (filters.page - 1) * filters.pageSize;

  const [rows, [totalRow]] = await Promise.all([
    db
      .select({
        id: prospects.id,
        folio: prospects.folio,
        temperature: prospects.temperature,
        firstName: prospects.firstName,
        lastName: prospects.lastName,
        phone: prospects.phone,
        email: prospects.email,
        branchId: prospects.branchId,
        branchName: branches.name,
        assignedUserId: prospects.assignedUserId,
        assignedUserName: users.name,
        previousSellerName,
        stageId: pipelineStages.id,
        stageName: pipelineStages.name,
        stageColor: stageColorSql(pipelineStages.category),
        stageCategory: pipelineStages.category,
        primaryProductName: productSummarySql(products.name, prospects.id),
        lastContactAt: prospects.lastContactAt,
        stageChangedAt: prospects.stageChangedAt,
        createdAt: prospects.createdAt,
        pendingFollowUpCount,
        nextFollowUpAt,
        hasOverdueFollowUp,
      })
      .from(prospects)
      .innerJoin(branches, eq(branches.id, prospects.branchId))
      .innerJoin(pipelineStages, eq(pipelineStages.id, prospects.stageId))
      .leftJoin(users, eq(users.id, prospects.assignedUserId))
      .leftJoin(
        products,
        and(eq(products.id, prospects.productId), eq(products.tenantId, prospects.tenantId)),
      )
      .where(where)
      .orderBy(...orderBy)
      .limit(filters.pageSize)
      .offset(offset),
    db.select({ total: count() }).from(prospects).where(where),
  ]);

  return {
    items: rows.map((r) => ({
      id: r.id,
      folio: r.folio,
      temperature: r.temperature,
      firstName: r.firstName,
      lastName: r.lastName,
      phone: r.phone,
      email: r.email,
      branchId: r.branchId,
      branchName: r.branchName,
      assignedUserId: r.assignedUserId,
      assignedUserName: r.assignedUserName,
      previousSellerName: r.previousSellerName,
      stage: { id: r.stageId, name: r.stageName, color: r.stageColor, category: r.stageCategory },
      primaryProductName: r.primaryProductName,
      lastContactAt: r.lastContactAt,
      stageChangedAt: r.stageChangedAt,
      createdAt: r.createdAt,
      pendingFollowUpCount: r.pendingFollowUpCount,
      nextFollowUpAt: r.nextFollowUpAt ? new Date(r.nextFollowUpAt) : null,
      hasOverdueFollowUp: Boolean(r.hasOverdueFollowUp),
    })),
    total: totalRow?.total ?? 0,
    page: filters.page,
    pageSize: filters.pageSize,
  };
}
