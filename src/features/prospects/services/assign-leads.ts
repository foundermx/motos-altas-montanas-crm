import "server-only";

import { and, eq } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { prospects, type Prospect } from "@/db/schema/prospects";
import { reassignPendingFollowUps } from "@/features/follow-ups/services/reassign-pending-follow-ups";
import { blockedAssigneeAudit } from "@/features/prospect-exceptions/services/blocked-assignee";
import { assertAssignable } from "@/features/users/queries/get-assignable-users";
import { recordActivity } from "@/lib/audit";
import type { TenantContext } from "@/lib/tenant/types";
import { fullName } from "@/lib/utils/format";

import { getMemberNames } from "../queries/get-member-names";

/**
 * Checks who may receive these leads (a seller assignable for every lead's branch, within the
 * actor's scope) and what the history needs. `leads` must come from a scope-checked query.
 */
export async function prepareAssignment(
  ctx: TenantContext,
  leads: readonly Prospect[],
  assignedUserId: string,
) {
  const branchIds = [...new Set(leads.map((p) => p.branchId))];
  const [to] = await Promise.all(
    branchIds.map((id) => assertAssignable(ctx, assignedUserId, id, { sellersOnly: true })),
  );
  if (!to) throw new Error("prepareAssignment: no leads");
  const [blocked, names] = await Promise.all([
    blockedAssigneeAudit(ctx, to),
    getMemberNames(
      ctx,
      leads.map((p) => p.assignedUserId),
    ),
  ]);
  return { to, blocked, names };
}

/** Gives one lead to its new seller, with its pending follow-ups and the audit entry. */
export async function writeAssignment(
  tx: DbExecutor,
  ctx: TenantContext,
  lead: Prospect,
  { to, blocked, names }: Awaited<ReturnType<typeof prepareAssignment>>,
): Promise<void> {
  await tx
    .update(prospects)
    .set({ assignedUserId: to.id })
    .where(and(eq(prospects.id, lead.id), eq(prospects.tenantId, ctx.tenantId)));
  const movedFollowUps = await reassignPendingFollowUps(tx, ctx, {
    prospectId: lead.id,
    fromUserId: lead.assignedUserId,
    toUserId: to.id,
  });
  await recordActivity(tx, {
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: "prospect.assigned",
    entityType: "prospect",
    entityId: lead.id,
    entityLabel: fullName(lead.firstName, lead.lastName),
    branchId: lead.branchId,
    changes: {
      assignedUser: {
        from: lead.assignedUserId ? (names.get(lead.assignedUserId) ?? null) : null,
        to: to.name,
      },
      ...blocked?.changes,
    },
    metadata: {
      ...blocked?.metadata,
      fromUserId: lead.assignedUserId,
      toUserId: to.id,
      movedFollowUps,
    },
  });
}
