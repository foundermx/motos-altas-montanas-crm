import "server-only";

import type { DbExecutor } from "@/db/client";
import { activityLogs } from "@/db/schema/activity-logs";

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
  | "user.invited"
  | "user.updated"
  | "user.role_changed"
  | "user.branch_changed"
  | "user.deactivated"
  | "user.portfolio_transferred"
  | "user.activated"
  | "user.password_reset"
  | "user.password_changed"
  | "user.phone_change_requested"
  | "user.phone_change_approved"
  | "user.phone_change_rejected"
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
  | "prospect.temperature_changed"
  | "prospect.stage_changed"
  | "prospect.assigned"
  | "prospect.branch_changed"
  | "prospect.deleted"
  | "prospect.restored"
  | "prospect.duplicate_requested"
  | "prospect.duplicate_approved"
  | "prospect.duplicate_rejected"
  | "prospect_exception.requested"
  | "prospect_exception.approved"
  | "prospect_exception.rejected"
  | "prospect_exception.approval_undone"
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

/**
 * Every field that can appear in `changes`. Extend this union when an action audits a new one:
 * `FIELD_LABELS` then fails `tsc` until it has its Spanish label, and a field stored as an id
 * (`…Id`) until it is shown by name, so the log never prints an internal name or a UUID.
 */
export type AuditedField =
  | "activityRetentionMonths"
  | "address"
  | "assignedUser"
  | "assignedUserId"
  | "blockedAssignee"
  | "homonymOf"
  | "branch"
  | "brand"
  | "category"
  | "city"
  | "code"
  | "color"
  | "contactMethodId"
  | "creditStatus"
  | "currency"
  | "deletionNote"
  | "description"
  | "dueAt"
  | "email"
  | "expectedPurchaseDate"
  | "financingCompanyId"
  | "firstName"
  | "followUpRescheduleDays"
  | "hasDownPayment"
  | "isDefault"
  | "label"
  | "lastName"
  | "model"
  | "name"
  | "notes"
  | "paymentInstrument"
  | "paymentMethod"
  | "phone"
  | "price"
  | "products"
  | "prospectAutoDeleteMonths"
  | "prospectDeleteAfterMonths"
  | "role"
  | "sessionIdleMinutes"
  | "sourceId"
  | "stage"
  | "stageId"
  | "status"
  | "temperature"
  | "temperature.cold"
  | "temperature.warm"
  | "temperature.hot"
  | "timezone"
  | "title"
  | "type"
  | "typeId"
  | "whatsappPhone"
  | "year";

/** `ActivityChanges` as written by the app (stored rows may hold fields no longer audited). */
export type AuditChanges = { [K in AuditedField]?: { from: unknown; to: unknown } };

export type RecordActivityInput = {
  tenantId: string;
  /** Null for system/seed operations. */
  actorUserId: string | null;
  action: ActivityAction;
  entityType: ActivityEntityType;
  entityId: string;
  entityLabel?: string | null;
  branchId?: string | null;
  changes?: AuditChanges | null;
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
