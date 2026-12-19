"use server";

import { subMonths } from "date-fns";

import { autoDeleteCandidates } from "@/features/prospects/services/auto-delete-inactive";
import { countPurgeable } from "@/features/audit-log/services/purge-activity";
import { runAction } from "@/lib/actions/run-action";
import { retentionCutoff } from "@/lib/audit/retention";

import { previewRetentionSchema } from "../schemas/tenant-schema";
import { nextDailyRun } from "../services/next-daily-run";

/** Hours (UTC) of the daily jobs in `vercel.json`. */
const PURGE_HOUR_UTC = 9;
const AUTO_DELETE_HOUR_UTC = 14;

/**
 * What the next nightly run would delete with these values, before saving them. Read-only and with
 * the very same conditions the jobs use.
 */
export async function previewRetention(input: unknown) {
  return runAction(
    {
      schema: previewRetentionSchema,
      permission: "tenant:settings",
      handler: async ({ input, ctx }) => {
        const now = new Date();
        const deleteAt = nextDailyRun(now, AUTO_DELETE_HOUR_UTC);
        const purgeAt = nextDailyRun(now, PURGE_HOUR_UTC);
        const [prospects, activities] = await Promise.all([
          autoDeleteCandidates(ctx.tenantId, subMonths(deleteAt, input.prospectAutoDeleteMonths)),
          countPurgeable(ctx.tenantId, retentionCutoff(purgeAt, input.activityRetentionMonths)),
        ]);
        return {
          prospects,
          prospectsAt: deleteAt.toISOString(),
          activities,
          activitiesAt: purgeAt.toISOString(),
        };
      },
    },
    input,
  );
}
