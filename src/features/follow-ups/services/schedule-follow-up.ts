import "server-only";

import type { DbExecutor } from "@/db/client";
import { followUps } from "@/db/schema/follow-ups";
import type { PipelineStageCategory } from "@/db/schema/catalogs";
import type { Prospect } from "@/db/schema/prospects";
import { assertCatalogItem } from "@/features/catalogs/queries/get-catalog-options";
import { assertAssignable } from "@/features/users/queries/get-assignable-users";
import { recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";
import type { TenantContext } from "@/lib/tenant/types";
import { fullName } from "@/lib/utils/format";

import {
  closedLeadFollowUpMessage,
  exceedsFollowUpHorizon,
  isPastDueAt,
  MAX_FOLLOW_UP_MONTHS_AHEAD,
  PAST_DUE_AT_MESSAGE,
} from "./follow-up-limits";

export type ScheduleInput = {
  title: string;
  typeId?: string | null;
  dueAt: Date;
  /** Null/absent → the prospect's seller, else the actor. */
  assignedUserId?: string | null;
  notes?: string | null;
};

export function assertDueAt(dueAt: Date, now: Date, field = "dueAt"): void {
  const message = isPastDueAt(dueAt, now)
    ? PAST_DUE_AT_MESSAGE
    : exceedsFollowUpHorizon(dueAt, now)
      ? `Máximo ${MAX_FOLLOW_UP_MONTHS_AHEAD} meses a futuro`
      : null;
  if (message) throw AppError.validation(message, { [field]: [message] });
}

/**
 * Everything that can refuse a new follow-up, before any write. `stage` is the one the lead will
 * be in when it is created (after the move, when it goes with an interaction).
 */
export async function prepareFollowUp(
  ctx: TenantContext,
  prospect: Prospect,
  stage: { category: PipelineStageCategory; name: string },
  input: ScheduleInput,
) {
  const closed = closedLeadFollowUpMessage(stage);
  if (closed) throw AppError.businessRule(closed);
  const assignee = await assertAssignable(
    ctx,
    input.assignedUserId ?? prospect.assignedUserId ?? ctx.userId,
    prospect.branchId,
  );
  if (input.typeId) await assertCatalogItem(ctx, "interaction_type", input.typeId);
  return { ...input, assignee };
}

/** Writes the follow-up and its audit entry inside the caller's transaction. */
export async function insertFollowUp(
  tx: DbExecutor,
  ctx: TenantContext,
  prospect: Prospect,
  f: Awaited<ReturnType<typeof prepareFollowUp>>,
): Promise<string> {
  const [row] = await tx
    .insert(followUps)
    .values({
      tenantId: ctx.tenantId,
      prospectId: prospect.id,
      assignedUserId: f.assignee.id,
      createdByUserId: ctx.userId,
      title: f.title,
      typeId: f.typeId ?? null,
      dueAt: f.dueAt,
      notes: f.notes ?? null,
    })
    .returning({ id: followUps.id });
  if (!row) throw new Error("insert returned no row");
  await recordActivity(tx, {
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: "follow_up.created",
    entityType: "follow_up",
    entityId: row.id,
    entityLabel: f.title,
    branchId: prospect.branchId,
    metadata: {
      prospectId: prospect.id,
      prospectName: fullName(prospect.firstName, prospect.lastName),
      dueAt: f.dueAt.toISOString(),
      assignedUserId: f.assignee.id,
      assignedUserName: f.assignee.name,
    },
  });
  return row.id;
}
