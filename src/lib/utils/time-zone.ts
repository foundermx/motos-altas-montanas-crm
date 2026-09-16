import { TZDate } from "@date-fns/tz";

import type { TenantSettings } from "@/db/schema/tenants";

/**
 * Business time zone helpers. All "today / this week / this month" boundaries and daily
 * buckets are computed in the TENANT's time zone (tenants.settings.timezone), never in the
 * server process zone (UTC on Vercel).
 */
export const DEFAULT_TIME_ZONE = "UTC";

export function tenantTimeZone(ctx: { tenant: { settings: TenantSettings } }): string {
  return ctx.tenant.settings.timezone || DEFAULT_TIME_ZONE;
}

/** Same instant, with a calendar that lives in `tz` (date-fns v4 respects it). */
export function inZone(date: Date, tz: string): TZDate {
  return new TZDate(date, tz);
}

/**
 * Re-interprets a date-only value (parsed as local midnight by the URL schemas) as that
 * calendar day in `tz`, so "2026-09-01" means September 1st for the business, not for the server.
 */
export function calendarDayInZone(dateOnly: Date, tz: string): TZDate {
  return new TZDate(dateOnly.getFullYear(), dateOnly.getMonth(), dateOnly.getDate(), tz);
}
