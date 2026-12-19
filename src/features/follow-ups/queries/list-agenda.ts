import "server-only";

import { and, asc, eq, gt, gte, isNull, lt, lte, or, type SQL } from "drizzle-orm";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { catalogItems } from "@/db/schema/catalogs";
import { followUps, type FollowUpStatus } from "@/db/schema/follow-ups";
import { prospects } from "@/db/schema/prospects";
import { getUserOptions, type UserOption } from "@/features/users/queries/get-assignable-users";
import { getDataScope, scopeCondition } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";
import { tenantTimeZone } from "@/lib/utils/time-zone";
import { fullName } from "@/lib/utils/format";

import type { AgendaFilters } from "../schemas/follow-up-schema";
import {
  agendaBounds,
  bucketCounts,
  bucketFollowUps,
  type AgendaBucket,
} from "../services/bucket-follow-ups";

export type AgendaItem = {
  id: string;
  title: string;
  status: FollowUpStatus;
  dueAt: Date;
  overdueRescheduleCount: number;
  completedAt: Date | null;
  notes: string | null;
  typeId: string | null;
  typeLabel: string | null;
  assignedUserId: string;
  assignedUserName: string;
  assignedUserImage: string | null;
  createdByUserId: string | null;
  prospectId: string;
  prospectName: string;
  prospectPhone: string | null;
  prospectStageId: string;
  prospectAssignedUserId: string | null;
  branchId: string;
};

export type AgendaResult = {
  items: AgendaItem[];
  /** More rows matched than `AGENDA_MAX_ITEMS`: the UI must say the list is partial. */
  truncated: boolean;
  /** Effective filters after scope narrowing (what the UI should display as selected). */
  effective: { assignedUserId: string | null; status: AgendaFilters["status"] };
  /** Members selectable in the "responsable" filter (empty for sellers). */
  userOptions: UserOption[];
  /** Pending counts in scope (ignores the status/date filters, honors the assignee filter). */
  summary: Record<AgendaBucket, number>;
};

/**
 * Scope of the agenda = the prospect's scope (`scopeCondition`) OR "assigned to me".
 * The second branch keeps a seller's own tasks visible even if the prospect was reassigned;
 * for wider scopes it is a no-op. Everything is pinned to `ctx.tenantId`.
 */
function agendaScope(ctx: TenantContext): SQL {
  const prospectScope = scopeCondition(ctx, {
    tenantId: prospects.tenantId,
    branchId: prospects.branchId,
    assignedUserId: prospects.assignedUserId,
    deletedAt: prospects.deletedAt,
  });
  const mine = and(
    eq(followUps.tenantId, ctx.tenantId),
    eq(followUps.assignedUserId, ctx.userId),
    isNull(prospects.deletedAt),
  );
  return and(eq(followUps.tenantId, ctx.tenantId), or(prospectScope, mine))!;
}

/** Narrows the requested assignee filter: sellers are pinned to themselves, others to their options. */
function resolveAssigneeFilter(
  ctx: TenantContext,
  requested: string | undefined,
  options: UserOption[],
): string | null {
  if (getDataScope(ctx).kind === "own") return ctx.userId;
  if (!requested) return null;
  return options.some((u) => u.id === requested) ? requested : null;
}

/** Safety cap for the agenda (a week or a pending list never legitimately exceeds this). */
export const AGENDA_MAX_ITEMS = 500;

/** `now` is the caller's instant, so the counters and the list it renders split at the same moment. */
export async function listAgenda(
  ctx: TenantContext,
  filters: AgendaFilters,
  now: Date = new Date(),
): Promise<AgendaResult> {
  const userOptions = getDataScope(ctx).kind === "own" ? [] : await getUserOptions(ctx);
  const assignedUserId = resolveAssigneeFilter(ctx, filters.assignedUserId, userOptions);

  const base: (SQL | undefined)[] = [agendaScope(ctx)];
  if (assignedUserId) base.push(eq(followUps.assignedUserId, assignedUserId));

  const conditions = [...base];
  const { status } = filters;
  if (status === "overdue" || status === "today" || status === "upcoming" || status === "later") {
    const { overdueBefore, todayEnd, upcomingEnd } = agendaBounds(now, tenantTimeZone(ctx));
    const [from, to] = {
      overdue: [null, lt(followUps.dueAt, overdueBefore)],
      today: [gte(followUps.dueAt, overdueBefore), lte(followUps.dueAt, todayEnd)],
      upcoming: [gt(followUps.dueAt, todayEnd), lte(followUps.dueAt, upcomingEnd)],
      later: [gt(followUps.dueAt, upcomingEnd), null],
    }[status];
    conditions.push(eq(followUps.status, "pending"), from ?? undefined, to ?? undefined);
  } else if (status !== "all") conditions.push(eq(followUps.status, status));
  if (filters.from) conditions.push(gte(followUps.dueAt, filters.from));
  if (filters.to) conditions.push(lte(followUps.dueAt, filters.to));

  const [rows, pendingRows] = await Promise.all([
    db
      .select({
        id: followUps.id,
        title: followUps.title,
        status: followUps.status,
        dueAt: followUps.dueAt,
        overdueRescheduleCount: followUps.overdueRescheduleCount,
        completedAt: followUps.completedAt,
        notes: followUps.notes,
        typeId: followUps.typeId,
        typeLabel: catalogItems.label,
        assignedUserId: followUps.assignedUserId,
        assignedUserName: users.name,
        assignedUserImage: users.image,
        createdByUserId: followUps.createdByUserId,
        prospectId: prospects.id,
        prospectFirstName: prospects.firstName,
        prospectLastName: prospects.lastName,
        prospectPhone: prospects.phone,
        prospectStageId: prospects.stageId,
        prospectAssignedUserId: prospects.assignedUserId,
        branchId: prospects.branchId,
      })
      .from(followUps)
      .innerJoin(
        prospects,
        and(eq(prospects.id, followUps.prospectId), eq(prospects.tenantId, followUps.tenantId)),
      )
      .innerJoin(users, eq(users.id, followUps.assignedUserId))
      .leftJoin(catalogItems, eq(catalogItems.id, followUps.typeId))
      .where(and(...conditions))
      .orderBy(asc(followUps.dueAt), asc(followUps.createdAt))
      .limit(AGENDA_MAX_ITEMS + 1),
    db
      .select({ dueAt: followUps.dueAt })
      .from(followUps)
      .innerJoin(
        prospects,
        and(eq(prospects.id, followUps.prospectId), eq(prospects.tenantId, followUps.tenantId)),
      )
      .where(and(...base, eq(followUps.status, "pending"))),
  ]);

  const truncated = rows.length > AGENDA_MAX_ITEMS;
  const items: AgendaItem[] = rows
    .slice(0, AGENDA_MAX_ITEMS)
    .map(({ prospectFirstName, prospectLastName, ...r }) => ({
      ...r,
      prospectName: fullName(prospectFirstName, prospectLastName),
    }));

  return {
    items,
    truncated,
    effective: { assignedUserId, status: filters.status },
    userOptions,
    summary: bucketCounts(bucketFollowUps(pendingRows, now, tenantTimeZone(ctx))),
  };
}
