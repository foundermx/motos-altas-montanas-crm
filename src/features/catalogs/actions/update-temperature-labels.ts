"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { tenants } from "@/db/schema/tenants";
import { resolveTemperatureLabels, TEMPERATURES } from "@/features/prospects/prospect-labels";
import { recordActivity, type AuditChanges } from "@/lib/audit";
import { runAction } from "@/lib/actions/run-action";

import { temperatureLabelsSchema } from "../schemas/temperature-labels-schema";

/** Renames/recolors the three temperature levels of the tenant (levels and rules stay fixed). */
export async function updateTemperatureLabels(input: unknown) {
  return runAction(
    {
      schema: temperatureLabelsSchema,
      permission: "catalogs:manage",
      handler: async ({ input, ctx }) => {
        await db.transaction(async (tx) => {
          const [before] = await tx
            .select({ settings: tenants.settings })
            .from(tenants)
            .where(eq(tenants.id, ctx.tenantId));
          const previous = resolveTemperatureLabels(before?.settings.temperatureLabels);
          await tx
            .update(tenants)
            .set({ settings: { ...(before?.settings ?? {}), temperatureLabels: input } })
            .where(eq(tenants.id, ctx.tenantId));

          const changes: AuditChanges = {};
          for (const t of TEMPERATURES) {
            const [from, to] = [previous[t], input[t]];
            if (from.label === to.label && from.color === to.color) continue;
            changes[`temperature.${t}` as const] = {
              from: `${from.label} ${from.color}`,
              to: `${to.label} ${to.color}`,
            };
          }
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "tenant.settings_updated",
            entityType: "tenant",
            entityId: ctx.tenantId,
            entityLabel: ctx.tenant.name,
            changes,
          });
        });
        revalidatePath("/", "layout");
        return { ok: true };
      },
    },
    input,
  );
}
