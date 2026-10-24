import { NextResponse } from "next/server";

import { sendDailyReminders } from "@/features/notifications/services/daily-reminders";
import { autoDeleteInactiveProspects } from "@/features/prospects/services/auto-delete-inactive";
import { isAuthorizedCronRequest } from "@/lib/cron/authorize-cron";
import { env } from "@/lib/env";

export const maxDuration = 300;

/**
 * Daily prospect jobs (schedule in `vercel.json`, 8:00 in Mexico City = 14:00 UTC):
 *  1. soft-delete prospects inactive beyond the tenant's limit;
 *  2. in-app reminders for follow-ups due today / overdue, with digests for managers.
 * Same auth as the other crons:
 *   curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/daily-prospect-jobs
 */
export async function GET(request: Request) {
  if (!isAuthorizedCronRequest(request.headers.get("authorization"), env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const autoDelete = await autoDeleteInactiveProspects();
    const reminders = await sendDailyReminders();
    const ok = [...autoDelete, ...reminders].every((t) => !t.error);
    return NextResponse.json({ ok, autoDelete, reminders }, { status: ok ? 200 : 500 });
  } catch (error) {
    console.error("[cron daily-prospect-jobs]", error);
    return NextResponse.json({ ok: false, error: "Job failed" }, { status: 500 });
  }
}
