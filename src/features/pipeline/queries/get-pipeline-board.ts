import "server-only";

import { and, desc, eq, ilike, lte, or, sql, type SQL } from "drizzle-orm";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { branches } from "@/db/schema/branches";
import { followUps } from "@/db/schema/follow-ups";
import { hasContactSql } from "@/features/interactions/queries/contact-interactions";
import { tenantTimeZone } from "@/lib/utils/time-zone";
import { products } from "@/db/schema/products";
import { prospects } from "@/db/schema/prospects";
import { getActiveStages } from "@/features/catalogs/queries/get-catalog-options";
import { CANCELLED_CATEGORY } from "@/features/prospects/services/cancel-rules";
import { productSummarySql } from "@/features/prospects/queries/product-summary";
import { getDataScope, resolveBranchFilter, scopeCondition } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";
import { fullName } from "@/lib/utils/format";

import {
  PIPELINE_COLUMN_LIMIT,
  computeDaysInStage,
  isTerminalCategory,
  type PipelineCard,
  type PipelineColumn,
} from "../lib/board-state";
import type { PipelineFilters } from "../schemas/pipeline-filters-schema";

export type PipelineBoard = { stages: PipelineColumn[] };

/** postgres-js returns raw `sql` timestamps as strings; declared columns come back as Date. */
function toDate(value: Date | string | null): Date | null {
  if (value === null || value === undefined) return null;
  return value instanceof Date ? value : new Date(value);
}

function buildWhere(ctx: TenantContext, filters: PipelineFilters): SQL {
  const scope = getDataScope(ctx);
  const conditions: (SQL | undefined)[] = [
    scopeCondition(ctx, {
      tenantId: prospects.tenantId,
      branchId: prospects.branchId,
      assignedUserId: prospects.assignedUserId,
      deletedAt: prospects.deletedAt,
    }),
  ];

  if (filters.q) {
    const pattern = `%${filters.q.replace(/[%_\\]/g, "\\$&")}%`;
    conditions.push(
      or(
        ilike(prospects.firstName, pattern),
        ilike(prospects.lastName, pattern),
        ilike(sql`${prospects.firstName} || ' ' || coalesce(${prospects.lastName}, '')`, pattern),
        ilike(prospects.phone, pattern),
        /^\d{1,9}$/.test(filters.q) ? eq(prospects.folio, Number(filters.q)) : undefined,
      ),
    );
  }

  // A branch filter can only narrow: out-of-scope requests collapse to the actor's own branch.
  const branchId = filters.branchId ? resolveBranchFilter(ctx, filters.branchId) : null;
  if (branchId) conditions.push(eq(prospects.branchId, branchId));

  // Sellers are already pinned to their own cards; for wider scopes the filter still runs
  // under `scopeCondition`, so an out-of-scope user id yields nothing instead of widening.
  if (filters.assignedUserId && scope.kind !== "own") {
    conditions.push(eq(prospects.assignedUserId, filters.assignedUserId));
  }

  return and(...conditions) ?? sql`true`;
}

/**
 * Kanban data: active stages in funnel order, the true prospect count per stage and the
 * `PIPELINE_COLUMN_LIMIT` most recently moved cards of each stage. Three round-trips total
 * (stages, counts, cards) regardless of the number of stages or cards.
 */
export async function getPipelineBoard(
  ctx: TenantContext,
  filters: PipelineFilters = {},
): Promise<PipelineBoard> {
  const where = buildWhere(ctx, filters);
  const now = new Date();

  // Cards ranked inside their stage so a single query can cap every column.
  const ranked = db
    .select({
      id: prospects.id,
      stageId: prospects.stageId,
      branchId: prospects.branchId,
      assignedUserId: prospects.assignedUserId,
      firstName: prospects.firstName,
      lastName: prospects.lastName,
      phone: prospects.phone,
      folio: prospects.folio,
      temperature: prospects.temperature,
      productId: prospects.productId,
      stageChangedAt: prospects.stageChangedAt,
      hasDownPayment: prospects.hasDownPayment,
      paymentInstrument: prospects.paymentInstrument,
      rn: sql<number>`row_number() over (partition by ${prospects.stageId} order by ${prospects.stageChangedAt} desc, ${prospects.id})`.as(
        "rn",
      ),
    })
    .from(prospects)
    .where(where)
    .as("ranked");

  // Pending follow-ups aggregated per prospect: next due date + overdue flag.
  const pendingFollowUps = db
    .select({
      prospectId: followUps.prospectId,
      nextDueAt: sql<string | Date>`min(${followUps.dueAt})`.as("next_due_at"),
      hasOverdue: sql<boolean>`bool_or(${followUps.dueAt} < now())`.as("has_overdue"),
    })
    .from(followUps)
    .where(and(eq(followUps.tenantId, ctx.tenantId), eq(followUps.status, "pending")))
    .groupBy(followUps.prospectId)
    .as("fu");

  const [stages, counts, rows] = await Promise.all([
    getActiveStages(ctx),
    db
      .select({ stageId: prospects.stageId, total: sql<number>`count(*)::int` })
      .from(prospects)
      .where(where)
      .groupBy(prospects.stageId),
    db
      .select({
        id: ranked.id,
        stageId: ranked.stageId,
        assignedUserId: ranked.assignedUserId,
        firstName: ranked.firstName,
        lastName: ranked.lastName,
        phone: ranked.phone,
        stageChangedAt: ranked.stageChangedAt,
        branchName: branches.name,
        assignedUserName: users.name,
        folio: ranked.folio,
        temperature: ranked.temperature,
        hasDownPayment: ranked.hasDownPayment,
        paymentInstrument: ranked.paymentInstrument,
        primaryProductName: productSummarySql(products.name, ranked.id),
        hasContact: hasContactSql(ctx.tenantId, ranked.id),
        nextFollowUpAt: pendingFollowUps.nextDueAt,
        hasOverdueFollowUp: pendingFollowUps.hasOverdue,
      })
      .from(ranked)
      .innerJoin(
        branches,
        and(eq(branches.id, ranked.branchId), eq(branches.tenantId, ctx.tenantId)),
      )
      .leftJoin(users, eq(users.id, ranked.assignedUserId))
      .leftJoin(
        products,
        and(eq(products.id, ranked.productId), eq(products.tenantId, ctx.tenantId)),
      )
      .leftJoin(pendingFollowUps, eq(pendingFollowUps.prospectId, ranked.id))
      .where(lte(ranked.rn, PIPELINE_COLUMN_LIMIT))
      .orderBy(desc(ranked.stageChangedAt), ranked.id),
  ]);

  const totals = new Map(counts.map((c) => [c.stageId, c.total]));
  const cardsByStage = new Map<string, PipelineCard[]>();
  for (const r of rows) {
    const stageChangedAt = toDate(r.stageChangedAt) ?? now;
    const card: PipelineCard = {
      id: r.id,
      fullName: fullName(r.firstName, r.lastName),
      folio: r.folio,
      temperature: r.temperature,
      phone: r.phone,
      branchName: r.branchName,
      assignedUserId: r.assignedUserId,
      assignedUserName: r.assignedUserName,
      primaryProductName: r.primaryProductName,
      stageChangedAt,
      daysInStage: computeDaysInStage(stageChangedAt, now, tenantTimeZone(ctx)),
      hasOverdueFollowUp: r.hasOverdueFollowUp ?? false,
      nextFollowUpAt: toDate(r.nextFollowUpAt),
      hasDownPayment: r.hasDownPayment,
      paymentInstrument: r.paymentInstrument,
      hasContact: r.hasContact,
    };
    const list = cardsByStage.get(r.stageId) ?? [];
    list.push(card);
    cardsByStage.set(r.stageId, list);
  }

  // Lost leads go last, after the sale, wherever the tenant ordered that stage.
  const ordered = [
    ...stages.filter((s) => s.category !== CANCELLED_CATEGORY),
    ...stages.filter((s) => s.category === CANCELLED_CATEGORY),
  ];
  return {
    stages: ordered.map((s) => ({
      ...s,
      total: totals.get(s.id) ?? 0,
      // A closed lead has nothing overdue, whatever old follow-up it still carries.
      prospects: (cardsByStage.get(s.id) ?? []).map((c) =>
        isTerminalCategory(s.category) ? { ...c, hasOverdueFollowUp: false } : c,
      ),
    })),
  };
}
