import { subMonths } from "date-fns";

import type { TenantSettings } from "@/db/schema/tenants";

import type { ActivityAction } from "./record-activity";

/**
 * How long an audit row lives.
 *  - `permanent`: never purged. Administrative/security operations (users, roles, branches,
 *    catalogs, settings) and the prospect's own change history (`prospect.*`), which the detail
 *    page shows as "Historial de cambios".
 *  - `operational`: the high-volume echo of daily work (every interaction and follow-up already
 *    lives in its own table). Deleted after the tenant's retention window.
 */
export type RetentionClass = "permanent" | "operational";

/** Exhaustive by construction: adding an `ActivityAction` without classifying it fails `tsc`. */
export const ACTION_RETENTION: Record<ActivityAction, RetentionClass> = {
  "tenant.created": "permanent",
  "tenant.settings_updated": "permanent",
  "tenant.activity_purged": "permanent",
  "branch.created": "permanent",
  "branch.updated": "permanent",
  "branch.deactivated": "permanent",
  "branch.activated": "permanent",
  "user.created": "permanent",
  "user.invited": "permanent",
  "user.updated": "permanent",
  "user.role_changed": "permanent",
  "user.branch_changed": "permanent",
  "user.deactivated": "permanent",
  "user.portfolio_transferred": "permanent",
  "user.activated": "permanent",
  "user.password_reset": "permanent",
  "user.password_changed": "permanent",
  "user.phone_change_requested": "permanent",
  "user.phone_change_approved": "permanent",
  "user.phone_change_rejected": "permanent",
  "product.created": "permanent",
  "product.updated": "permanent",
  "product.deactivated": "permanent",
  "product.activated": "permanent",
  "catalog.created": "permanent",
  "catalog.updated": "permanent",
  "catalog.deactivated": "permanent",
  "catalog.activated": "permanent",
  "stage.created": "permanent",
  "stage.updated": "permanent",
  "stage.reordered": "permanent",
  "stage.deactivated": "permanent",
  "stage.activated": "permanent",
  "prospect.created": "permanent",
  "prospect.updated": "permanent",
  "prospect.temperature_changed": "permanent",
  "prospect.stage_changed": "permanent",
  "prospect.assigned": "permanent",
  "prospect.branch_changed": "permanent",
  "prospect.deleted": "permanent",
  "prospect.restored": "permanent",
  "prospect.duplicate_requested": "permanent",
  "prospect.duplicate_approved": "permanent",
  "prospect.duplicate_rejected": "permanent",
  "prospect_exception.requested": "permanent",
  "prospect_exception.approved": "permanent",
  "prospect_exception.rejected": "permanent",
  "prospect_exception.approval_undone": "permanent",
  "interaction.created": "operational",
  "interaction.deleted": "operational",
  "follow_up.created": "operational",
  "follow_up.updated": "operational",
  "follow_up.completed": "operational",
  "follow_up.cancelled": "operational",
  "follow_up.deleted": "operational",
};

/** Actions the purge job is allowed to delete. */
export const OPERATIONAL_ACTIONS: readonly ActivityAction[] = (
  Object.keys(ACTION_RETENTION) as ActivityAction[]
).filter((action) => ACTION_RETENTION[action] === "operational");

/** Choices offered in the tenant settings, in months. */
export const ACTIVITY_RETENTION_MONTHS_OPTIONS = [2, 3, 6, 12, 24] as const;
export type ActivityRetentionMonths = (typeof ACTIVITY_RETENTION_MONTHS_OPTIONS)[number];
/** Fallback for tenants that never chose (ADR 012). Kept at 3 so no live tenant purges sooner. */
export const DEFAULT_ACTIVITY_RETENTION_MONTHS: ActivityRetentionMonths = 3;
/**
 * What a new tenant starts with: the client asked for "máximo 2 meses" (46). Existing tenants keep
 * theirs until an admin picks 2 in Configuración (the next nightly purge then applies it).
 */
export const NEW_TENANT_ACTIVITY_RETENTION_MONTHS: ActivityRetentionMonths = 2;

export function isActivityRetentionMonths(value: unknown): value is ActivityRetentionMonths {
  return (ACTIVITY_RETENTION_MONTHS_OPTIONS as readonly number[]).includes(value as number);
}

/** Retention window of a tenant; unknown/missing values fall back to the default. */
export function tenantActivityRetentionMonths(
  settings: Pick<TenantSettings, "activityRetentionMonths">,
): ActivityRetentionMonths {
  const v = settings.activityRetentionMonths;
  return isActivityRetentionMonths(v) ? v : DEFAULT_ACTIVITY_RETENTION_MONTHS;
}

/** Operational rows created strictly before this instant are eligible for deletion. */
export function retentionCutoff(now: Date, months: ActivityRetentionMonths): Date {
  return subMonths(now, months);
}
