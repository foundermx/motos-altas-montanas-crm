"use server";

import { eq } from "drizzle-orm";

import { db } from "@/db/client";
import { tenants } from "@/db/schema/tenants";
import { diffChanges, recordActivity } from "@/lib/audit";
import { runAction } from "@/lib/actions/run-action";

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
              },
              { name: input.name, timezone: input.timezone, currency: input.currency },
              ["name", "timezone", "currency"],
            ),
          });
          return { id: updated?.id };
        });
      },
    },
    input,
  );
}
