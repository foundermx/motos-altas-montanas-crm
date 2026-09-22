import { NextResponse } from "next/server";

import { purgeExpiredActivity } from "@/features/audit-log/services/purge-activity";
import { isAuthorizedCronRequest } from "@/lib/cron/authorize-cron";
import { env } from "@/lib/env";

/** Explicit bound for a large first backlog (batches of 5 000 take well under a second each). */
export const maxDuration = 300;

/**
 * Daily audit-log retention job (schedule in `vercel.json`). Vercel Cron calls it with
 * `Authorization: Bearer $CRON_SECRET`; anything else gets 401. Locally:
 *   curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/purge-activity
 * Responds 500 (with the per-tenant results) when any tenant's purge failed, so Vercel logs it.
 */
export async function GET(request: Request) {
  if (!isAuthorizedCronRequest(request.headers.get("authorization"), env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const tenants = await purgeExpiredActivity();
    const ok = tenants.every((t) => !t.error);
    return NextResponse.json({ ok, tenants }, { status: ok ? 200 : 500 });
  } catch (error) {
    console.error("[cron purge-activity]", error);
    return NextResponse.json({ ok: false, error: "Purge failed" }, { status: 500 });
  }
}
