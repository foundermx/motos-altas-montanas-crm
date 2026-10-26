import "server-only";

import type { DbExecutor } from "@/db/client";
import { activityLogs, type ActivityChanges } from "@/db/schema/activity-logs";

/**
 * Known audit actions. Extend this union when a new auditable operation appears so the
 * activity log UI can label/filter it. Format: `<entity>.<verb>`.
 */
export type ActivityAction =
  | "tenant.created"
  | "tenant.settings_updated"
  | "tenant.activity_purged"
  | "branch.created"
  | "branch.updated"
  | "branch.deactivated"
  | "branch.activated"
  | "user.created"
  | "user.updated"
  | "user.role_changed"
  | "user.branch_changed"
  | "user.deactivated"
  | "user.activated"
  | "user.password_reset"
  | "user.password_changed"
  | "product.created"
  | "product.updated"
  | "product.deactivated"
  | "product.activated"
  | "catalog.created"
  | "catalog.updated"
  | "catalog.deactivated"
  | "catalog.activated"
  | "stage.created"
  | "stage.updated"
  | "stage.reordered"
  | "stage.deactivated"
  | "stage.activated"
  | "prospect.created"
  | "prospect.updated"
  | "prospect.stage_changed"
  | "prospect.assigned"
  | "prospect.branch_changed"
  | "prospect.deleted"
  | "prospect.restored"
  | "prospect_exception.requested"
  | "prospect_exception.approved"
  | "prospect_exception.rejected"
  | "interaction.created"
  | "interaction.deleted"
  | "follow_up.created"
  | "follow_up.updated"
  | "follow_up.completed"
  | "follow_up.cancelled"
  | "follow_up.deleted";

export type ActivityEntityType =
  | "tenant"
  | "branch"
  | "user"
  | "product"
  | "catalog_item"
  | "pipeline_stage"
  | "prospect"
  | "prospect_exception"
  | "interaction"
  | "follow_up";

export type RecordActivityInput = {
  tenantId: string;
  /** Null for system/seed operations. */
  actorUserId: string | null;
  action: ActivityAction;
  entityType: ActivityEntityType;
  entityId: string;
  entityLabel?: string | null;
  branchId?: string | null;
  changes?: ActivityChanges | null;
  metadata?: Record<string, unknown> | null;
};

/**
 * The ONE way to write audit entries. Pass the transaction handle when the business
 * mutation runs inside a transaction so the log is atomic with the change.
 * Returns the new row's id (most callers ignore it; the purge job updates its own evidence row).
 */
export async function recordActivity(
  executor: DbExecutor,
  input: RecordActivityInput,
): Promise<{ id: string }> {
  const changes = input.changes && Object.keys(input.changes).length > 0 ? input.changes : null;
  const [row] = await executor
    .insert(activityLogs)
    .values({
      tenantId: input.tenantId,
      actorUserId: input.actorUserId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      entityLabel: input.entityLabel ?? null,
      branchId: input.branchId ?? null,
      changes,
      metadata: input.metadata ?? null,
    })
    .returning({ id: activityLogs.id });
  if (!row) throw new Error("recordActivity: insert returned no row");
  return row;
}
