import { addMonths } from "date-fns";

import type { TenantSettings } from "@/db/schema/tenants";

/**
 * Prospect lifetime rules (per tenant, `tenants.settings`):
 *  - a manager may delete a prospect only after `prospectDeleteAfterMonths` without activity
 *    (protects the seller who registered it while the customer decides);
 *  - the daily job deletes non-converted prospects after `prospectAutoDeleteMonths` without
 *    activity, so the base does not fill with dead leads and the person can be registered again.
 * Deletion is a soft delete (`deletedAt` + `deletionReason`) and feeds the "deleted per month" report.
 */
export const PROSPECT_DELETE_AFTER_MONTHS_OPTIONS = [1, 2, 3] as const;
export const DEFAULT_PROSPECT_DELETE_AFTER_MONTHS = 2;

export const PROSPECT_AUTO_DELETE_MONTHS_OPTIONS = [3, 6, 9, 12] as const;
export const DEFAULT_PROSPECT_AUTO_DELETE_MONTHS = 6;

function pick<T extends readonly number[]>(options: T, value: unknown, fallback: number): number {
  return (options as readonly number[]).includes(value as number) ? (value as number) : fallback;
}

export function tenantProspectDeleteAfterMonths(
  settings: Pick<TenantSettings, "prospectDeleteAfterMonths">,
): number {
  return pick(
    PROSPECT_DELETE_AFTER_MONTHS_OPTIONS,
    settings.prospectDeleteAfterMonths,
    DEFAULT_PROSPECT_DELETE_AFTER_MONTHS,
  );
}

export function tenantProspectAutoDeleteMonths(
  settings: Pick<TenantSettings, "prospectAutoDeleteMonths">,
): number {
  return pick(
    PROSPECT_AUTO_DELETE_MONTHS_OPTIONS,
    settings.prospectAutoDeleteMonths,
    DEFAULT_PROSPECT_AUTO_DELETE_MONTHS,
  );
}

export const MIN_DELETION_NOTE_LENGTH = 10;
export const DELETION_NOTE_TOO_SHORT = `Escribe al menos ${MIN_DELETION_NOTE_LENGTH} caracteres`;

/** First instant a manager may delete a prospect whose last activity was `lastActivityAt`. */
export function manualDeleteAvailableAt(lastActivityAt: Date, months: number): Date {
  return addMonths(lastActivityAt, months);
}

export function canDeleteProspectNow(lastActivityAt: Date, months: number, now: Date): boolean {
  return manualDeleteAvailableAt(lastActivityAt, months).getTime() <= now.getTime();
}
