import { addDays, addMonths, endOfDay } from "date-fns";

import type { TenantSettings } from "@/db/schema/tenants";
import { can, type Actor } from "@/lib/permissions/can";
import { inZone } from "@/lib/utils/time-zone";

/**
 * Limits on follow-up dates (pure; shared by actions and pages):
 *  - nobody schedules further than `MAX_FOLLOW_UP_MONTHS_AHEAD`: a pending follow-up counts as
 *    activity until its due date, so a far-future one would make the lead undeletable;
 *  - an overdue follow-up blocks its seller from registering prospects, so the seller may not make
 *    it disappear: no cancelling or deleting, completing needs a note saying what happened, and
 *    rescheduling needs a written reason and stays within the tenant's `followUpRescheduleDays`.
 *    Managers (never blocked) are exempt.
 */
export const MAX_FOLLOW_UP_MONTHS_AHEAD = 12;
export const FOLLOW_UP_RESCHEDULE_DAYS_OPTIONS = [1, 3, 7, 15, 30, 60, 90] as const;
export const DEFAULT_FOLLOW_UP_RESCHEDULE_DAYS = 7;
export const MIN_OVERDUE_NOTE_LENGTH = 5;

export function tenantFollowUpRescheduleDays(
  settings: Pick<TenantSettings, "followUpRescheduleDays">,
): number {
  const v = settings.followUpRescheduleDays;
  return (FOLLOW_UP_RESCHEDULE_DAYS_OPTIONS as readonly number[]).includes(v as number)
    ? (v as number)
    : DEFAULT_FOLLOW_UP_RESCHEDULE_DAYS;
}

export function exceedsFollowUpHorizon(dueAt: Date, now: Date): boolean {
  return dueAt.getTime() > addMonths(now, MAX_FOLLOW_UP_MONTHS_AHEAD).getTime();
}

/** Last instant (end of that day, tenant time zone) a locked follow-up may be moved to. */
export function latestRescheduleDueAt(now: Date, days: number, timeZone: string): Date {
  return new Date(endOfDay(addDays(inZone(now, timeZone), days)).getTime());
}

/** Whether the actor is under the overdue restrictions for this follow-up. */
export function isOverdueLocked(
  actor: Actor,
  followUp: { status: string; dueAt: Date },
  overdueCutoff: Date,
): boolean {
  return (
    followUp.status === "pending" &&
    followUp.dueAt.getTime() < overdueCutoff.getTime() &&
    !can(actor, "prospects:bypass_overdue_block")
  );
}
