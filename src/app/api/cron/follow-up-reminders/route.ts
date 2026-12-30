import { NextResponse } from "next/server";

import { sendDueSoonReminders } from "@/features/notifications/services/due-soon-reminders";
import { isAuthorizedCronRequest } from "@/lib/cron/authorize-cron";
import { env } from "@/lib/env";

export const maxDuration = 60;

/**
 * Every 15 minutes (`schedules` in vercel.json): reminds sellers of the follow-ups coming up
 * shortly, as a bell notice and a push that open the lead. Same auth as the other crons:
 *   curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/follow-up-reminders
 */
export async function GET(request: Request) {
  if (!isAuthorizedCronRequest(request.headers.get("authorization"), env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const results = await sendDueSoonReminders();
    const ok = results.every((r) => !r.error);
    return NextResponse.json({ ok, results }, { status: ok ? 200 : 500 });
  } catch (error) {
    console.error("[cron follow-up-reminders]", error);
    return NextResponse.json({ ok: false, error: "Job failed" }, { status: 500 });
  }
}
