import "server-only";

import { and, asc, count, desc, eq, exists, gte, ilike, lte, or, sql, type SQL } from "drizzle-orm";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { branches } from "@/db/schema/branches";
import { pipelineStages, type PipelineStageCategory } from "@/db/schema/catalogs";
import { followUps } from "@/db/schema/follow-ups";
import { products } from "@/db/schema/products";
import { prospectProducts, prospects } from "@/db/schema/prospects";
import { getUserOptions } from "@/features/users/queries/get-assignable-users";
import { resolveBranchFilter, scopeCondition } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";
import { resolvePeriod, type DateRange } from "@/lib/utils/date-range";
import { tenantTimeZone } from "@/lib/utils/time-zone";

import type { ProspectFilters, ProspectSortField } from "../schemas/prospect-filters-schema";

export type ProspectListItem = {
  id: string;
  firstName: string;
  lastName: string | null;
  phone: string | null;
  email: string | null;
  branchId: string;
  branchName: string;
  assignedUserId: string | null;
  assignedUserName: string | null;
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

const SORT_COLUMNS = {
  createdAt: prospects.createdAt,
  lastContactAt: prospects.lastContactAt,
  stageChangedAt: prospects.stageChangedAt,
} as const satisfies Record<ProspectSortField, unknown>;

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
  if (filters.assignedUserId) {
    const visible = await getUserOptions(ctx);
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
      ),
    );
  }

  if (filters.productId) {
    conditions.push(
      exists(
        db
          .select({ one: sql`1` })
          .from(prospectProducts)
          .where(
            and(
              eq(prospectProducts.tenantId, ctx.tenantId),
              eq(prospectProducts.prospectId, prospects.id),
              eq(prospectProducts.productId, filters.productId),
            ),
          ),
      ),
    );
  }

  const range = resolveProspectDateRange(filters, new Date(), tenantTimeZone(ctx));
  if (range) {
    conditions.push(gte(prospects.createdAt, range.from), lte(prospects.createdAt, range.to));
  }

  const where = and(...conditions);

  const sortColumn = SORT_COLUMNS[filters.sort];
  const orderBy =
    filters.dir === "asc"
      ? [sql`${sortColumn} asc nulls last`, asc(prospects.id)]
      : [sql`${sortColumn} desc nulls last`, desc(prospects.id)];

  // Scalar subqueries keep the list a single round-trip (no N+1).
  const primaryProductName = sql<string | null>`(
    select ${products.name} from ${prospectProducts}
    inner join ${products} on ${products.id} = ${prospectProducts.productId}
    where ${prospectProducts.prospectId} = ${prospects.id}
      and ${prospectProducts.tenantId} = ${prospects.tenantId}
    order by ${prospectProducts.isPrimary} desc, ${prospectProducts.createdAt} asc
    limit 1
  )`;
  const pendingFollowUpCount = sql<number>`(
    select count(*)::int from ${followUps}
    where ${followUps.prospectId} = ${prospects.id}
      and ${followUps.tenantId} = ${prospects.tenantId}
      and ${followUps.status} = 'pending'
  )`;
  const nextFollowUpAt = sql<Date | null>`(
    select min(${followUps.dueAt}) from ${followUps}
    where ${followUps.prospectId} = ${prospects.id}
      and ${followUps.tenantId} = ${prospects.tenantId}
      and ${followUps.status} = 'pending'
  )`;

  const hasOverdueFollowUp = sql<boolean>`exists (
    select 1 from ${followUps}
    where ${followUps.prospectId} = ${prospects.id}
      and ${followUps.tenantId} = ${prospects.tenantId}
      and ${followUps.status} = 'pending'
      and ${followUps.dueAt} < now()
  )`;

  const offset = (filters.page - 1) * filters.pageSize;

  const [rows, [totalRow]] = await Promise.all([
    db
      .select({
        id: prospects.id,
        firstName: prospects.firstName,
        lastName: prospects.lastName,
        phone: prospects.phone,
        email: prospects.email,
        branchId: prospects.branchId,
        branchName: branches.name,
        assignedUserId: prospects.assignedUserId,
        assignedUserName: users.name,
        stageId: pipelineStages.id,
        stageName: pipelineStages.name,
        stageColor: pipelineStages.color,
        stageCategory: pipelineStages.category,
        primaryProductName,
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
      .where(where)
      .orderBy(...orderBy)
      .limit(filters.pageSize)
      .offset(offset),
    db.select({ total: count() }).from(prospects).where(where),
  ]);

  return {
    items: rows.map((r) => ({
      id: r.id,
      firstName: r.firstName,
      lastName: r.lastName,
      phone: r.phone,
      email: r.email,
      branchId: r.branchId,
      branchName: r.branchName,
      assignedUserId: r.assignedUserId,
      assignedUserName: r.assignedUserName,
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
