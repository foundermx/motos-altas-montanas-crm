"use server";

import { eq } from "drizzle-orm";

import { db } from "@/db/client";
import { tenants } from "@/db/schema/tenants";
import { diffChanges, recordActivity } from "@/lib/audit";
import { tenantActivityRetentionMonths } from "@/lib/audit/retention";
import { runAction } from "@/lib/actions/run-action";
import { tenantSessionIdleMinutes } from "@/lib/auth/session-idle";
import { tenantFollowUpRescheduleDays } from "@/features/follow-ups/services/follow-up-limits";
import {
  tenantProspectAutoDeleteMonths,
  tenantProspectDeleteAfterMonths,
} from "@/features/prospects/services/prospect-retention";

import { updateTenantSettingsSchema } from "../schemas/tenant-schema";

export async function updateTenantSettings(input: unknown) {
  return runAction(
    {
      schema: updateTenantSettingsSchema,
      permission: "tenant:settings",
      handler: async ({ input, ctx }) => {
        return db.transaction(async (tx) => {
          const before = await tx.query.tenants.findFirst({ where: eq(tenants.id, ctx.tenantId) });
          const nextSettings = {
            ...(before?.settings ?? {}),
            timezone: input.timezone,
            currency: input.currency,
            activityRetentionMonths: input.activityRetentionMonths,
            prospectDeleteAfterMonths: input.prospectDeleteAfterMonths,
            prospectAutoDeleteMonths: input.prospectAutoDeleteMonths,
            sessionIdleMinutes: input.sessionIdleMinutes,
            followUpRescheduleDays: input.followUpRescheduleDays,
          };
          const [updated] = await tx
            .update(tenants)
            .set({ name: input.name, settings: nextSettings })
            .where(eq(tenants.id, ctx.tenantId))
            .returning();
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "tenant.settings_updated",
            entityType: "tenant",
            entityId: ctx.tenantId,
            entityLabel: input.name,
            changes: diffChanges(
              {
                name: before?.name,
                timezone: before?.settings.timezone,
                currency: before?.settings.currency,
                // Effective value, so tenants created before the setting existed do not log "— → 12".
                activityRetentionMonths: before
                  ? tenantActivityRetentionMonths(before.settings)
                  : undefined,
                prospectDeleteAfterMonths: before
                  ? tenantProspectDeleteAfterMonths(before.settings)
                  : undefined,
                prospectAutoDeleteMonths: before
                  ? tenantProspectAutoDeleteMonths(before.settings)
                  : undefined,
                sessionIdleMinutes: before ? tenantSessionIdleMinutes(before.settings) : undefined,
                followUpRescheduleDays: before
                  ? tenantFollowUpRescheduleDays(before.settings)
                  : undefined,
              },
              {
                name: input.name,
                timezone: input.timezone,
                currency: input.currency,
                activityRetentionMonths: input.activityRetentionMonths,
                prospectDeleteAfterMonths: input.prospectDeleteAfterMonths,
                prospectAutoDeleteMonths: input.prospectAutoDeleteMonths,
                sessionIdleMinutes: input.sessionIdleMinutes,
                followUpRescheduleDays: input.followUpRescheduleDays,
              },
              [
                "name",
                "timezone",
                "currency",
                "activityRetentionMonths",
                "prospectDeleteAfterMonths",
                "prospectAutoDeleteMonths",
                "sessionIdleMinutes",
                "followUpRescheduleDays",
              ],
            ),
          });
          return { id: updated?.id };
        });
      },
    },
    input,
  );
}
