import { canAccessRecord, getDataScope } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";

import type { FollowUpItemData } from "../components/follow-up-item";
import type { AgendaItem } from "../queries/list-agenda";
import { agendaBounds, isOverdue } from "./bucket-follow-ups";
import {
  isOverdueLocked,
  overdueReschedulesLeft,
  tenantFollowUpRescheduleDays,
} from "./follow-up-limits";

/** A manager nudges the seller instead of completing a follow-up that isn't theirs. */
export function remindsOnly(ctx: TenantContext, assignedUserId: string): boolean {
  return getDataScope(ctx).kind !== "own" && assignedUserId !== ctx.userId;
}

/** Agenda row → what `FollowUpItem` needs, with the actor's limits resolved on the server. */
export function agendaItemData(ctx: TenantContext, r: AgendaItem, now: Date): FollowUpItemData {
  return {
    id: r.id,
    title: r.title,
    status: r.status,
    dueAt: r.dueAt,
    completedAt: r.completedAt,
    notes: r.notes,
    typeId: r.typeId,
    typeLabel: r.typeLabel,
    assignedUserId: r.assignedUserId,
    assignedUserName: r.assignedUserName,
    assignedUserImage: r.assignedUserImage,
    isOverdue: r.status === "pending" && isOverdue(r.dueAt, now),
    canManage: true,
    remindOnly: remindsOnly(ctx, r.assignedUserId),
    overdueLocked: isOverdueLocked(ctx, r, agendaBounds(now).overdueBefore),
    rescheduleMaxDays: tenantFollowUpRescheduleDays(ctx.tenant.settings),
    overdueReschedulesLeft: overdueReschedulesLeft(r.overdueRescheduleCount),
    prospectStageId: canAccessRecord(ctx, {
      tenantId: ctx.tenantId,
      branchId: r.branchId,
      assignedUserId: r.prospectAssignedUserId,
    })
      ? r.prospectStageId
      : null,
    prospect: { id: r.prospectId, name: r.prospectName, phone: r.prospectPhone },
  };
}
