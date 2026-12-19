import { addDays, addMonths, endOfDay, startOfMinute } from "date-fns";

import type { PipelineStageCategory } from "@/db/schema/catalogs";
import type { TenantSettings } from "@/db/schema/tenants";
import { CANCELLED_CATEGORY } from "@/features/prospects/services/cancel-rules";
import { CONVERTED_CATEGORY } from "@/features/prospects/services/convert-rules";
import { TZDate } from "@date-fns/tz";

import { can, type Actor } from "@/lib/permissions/can";
import { DISPLAY_TIME_ZONE } from "@/lib/utils/format";
import { inZone } from "@/lib/utils/time-zone";

/**
 * Limits on follow-up dates (pure; shared by actions and pages):
 *  - nobody schedules further than `MAX_FOLLOW_UP_MONTHS_AHEAD`: a pending follow-up counts as
 *    activity until its due date, so a far-future one would make the lead undeletable;
 *  - an overdue follow-up blocks its seller from registering prospects, so the seller may not make
 *    it disappear: no cancelling or deleting, and
 *    rescheduling needs a written reason, stays within the tenant's `followUpRescheduleDays` and
 *    happens at most `MAX_OVERDUE_RESCHEDULES` times, or the day limit could be renewed forever.
 *    These rules stay on after a reschedule, or moving it to tomorrow would lift them all.
 *    Managers (never blocked) are exempt.
 *  - nobody schedules into the past: the follow-up would be overdue at once and block its seller.
 */
export const MAX_FOLLOW_UP_MONTHS_AHEAD = 12;
export const FOLLOW_UP_RESCHEDULE_DAYS_OPTIONS = [1, 3, 7, 15, 30, 60, 90] as const;
export const DEFAULT_FOLLOW_UP_RESCHEDULE_DAYS = 7;
export const MIN_OVERDUE_NOTE_LENGTH = 5;
/** Completing any follow-up (overdue or not) needs a note of how it went. */
export const MIN_COMPLETION_NOTE_LENGTH = 10;
export const MAX_OVERDUE_RESCHEDULES = 2;

/**
 * A sale or a lost lead closed its agenda (`changeStage` cancels its pending follow-ups), so nothing
 * new is scheduled on it and it never blocks its seller (50). `null` = it can have follow-ups.
 */
export function closedLeadFollowUpMessage(stage: {
  category: PipelineStageCategory;
  name: string;
}): string | null {
  return stage.category === CONVERTED_CATEGORY || stage.category === CANCELLED_CATEGORY
    ? `El prospecto está en «${stage.name}»: ya no se le programan seguimientos`
    : null;
}

export function overdueReschedulesLeft(usedCount: number): number {
  return Math.max(0, MAX_OVERDUE_RESCHEDULES - usedCount);
}

export function tenantFollowUpRescheduleDays(
  settings: Pick<TenantSettings, "followUpRescheduleDays">,
): number {
  const v = settings.followUpRescheduleDays;
  return (FOLLOW_UP_RESCHEDULE_DAYS_OPTIONS as readonly number[]).includes(v as number)
    ? (v as number)
    : DEFAULT_FOLLOW_UP_RESCHEDULE_DAYS;
}

export const PAST_DUE_AT_MESSAGE = "Esa fecha y hora ya pasaron: elige una a partir de ahora";

/** Before the current minute (the date input has no seconds, so "now" itself is allowed). */
export function isPastDueAt(dueAt: Date, now: Date): boolean {
  return dueAt.getTime() < startOfMinute(now).getTime();
}

/** Default for a new follow-up: in `days` (tomorrow) at 10:00 in the business time zone. */
export function defaultFollowUpDueAt(now: Date, timeZone = DISPLAY_TIME_ZONE, days = 1): Date {
  const today = new TZDate(now, timeZone);
  const due = new TZDate(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() + days,
    10,
    0,
    timeZone,
  );
  return new Date(due.getTime());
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
  followUp: { status: string; dueAt: Date; overdueRescheduleCount: number },
  overdueCutoff: Date,
): boolean {
  return (
    followUp.status === "pending" &&
    (followUp.dueAt.getTime() < overdueCutoff.getTime() || followUp.overdueRescheduleCount > 0) &&
    !can(actor, "prospects:bypass_overdue_block")
  );
}
