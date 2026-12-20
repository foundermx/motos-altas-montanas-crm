import "server-only";

import { subDays } from "date-fns";
import { and, count, desc, eq, gte, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { cache } from "react";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { branches } from "@/db/schema/branches";
import { phoneChangeRequests, type PhoneChangeStatus } from "@/db/schema/phone-change-requests";
import { assertCan } from "@/lib/permissions/can";
import { scopeCondition } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";

export type PhoneChangeListItem = {
  id: string;
  status: PhoneChangeStatus;
  requesterName: string;
  branchName: string | null;
  previousPhone: string | null;
  requestedPhone: string;
  reason: string | null;
  createdAt: Date;
  decidedByName: string | null;
  decidedAt: Date | null;
};

const HISTORY_DAYS = 30;

const t = phoneChangeRequests;

/** Tenant-wide approvers see every request; a branch manager only those of their branch. */
function phoneChangeScope(ctx: TenantContext) {
  return scopeCondition(ctx, {
    tenantId: t.tenantId,
    branchId: t.branchId,
    assignedUserId: t.userId,
  });
}

/** Pending requests first + the last 30 days of resolved ones. Approvers only. */
export async function listPhoneChanges(ctx: TenantContext): Promise<PhoneChangeListItem[]> {
  assertCan(ctx, "users:approve_phone_change");
  const requester = alias(users, "requester");
  const decider = alias(users, "decider");

  return db
    .select({
      id: t.id,
      status: t.status,
      requesterName: requester.name,
      branchName: branches.name,
      previousPhone: t.previousPhone,
      requestedPhone: t.requestedPhone,
      reason: t.reason,
      createdAt: t.createdAt,
      decidedByName: decider.name,
      decidedAt: t.decidedAt,
    })
    .from(t)
    .innerJoin(requester, eq(requester.id, t.userId))
    .leftJoin(branches, eq(branches.id, t.branchId))
    .leftJoin(decider, eq(decider.id, t.decidedByUserId))
    .where(
      and(
        phoneChangeScope(ctx),
        or(eq(t.status, "pending"), gte(t.createdAt, subDays(new Date(), HISTORY_DAYS))),
      ),
    )
    .orderBy(sql`(${t.status} = 'pending') desc`, desc(t.createdAt))
    .limit(200);
}

/** Pending requests count (sidebar badge). */
/** Request-memoized: the layout's bottom bar, the sidebar and "Mi equipo hoy" all ask for it. */
export const countPendingPhoneChanges = cache(async (ctx: TenantContext): Promise<number> => {
  const [row] = await db
    .select({ total: count() })
    .from(t)
    .where(and(phoneChangeScope(ctx), eq(t.status, "pending")));
  return row?.total ?? 0;
});
