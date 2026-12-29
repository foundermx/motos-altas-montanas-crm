"use server";

import { db } from "@/db/client";
import { pushSubscriptions } from "@/db/schema/push-subscriptions";
import { runAction } from "@/lib/actions/run-action";

import { pushSubscriptionSchema } from "../schemas/notification-schema";

/**
 * This browser receives the current user's notices. A browser shared by several people follows
 * whoever turned notices on (or opened the app) last. Not audited: personal device setting.
 */
export async function savePushSubscription(input: unknown) {
  return runAction(
    {
      schema: pushSubscriptionSchema,
      handler: async ({ input, ctx }) => {
        const owner = { tenantId: ctx.tenantId, userId: ctx.userId, ...input.keys };
        await db
          .insert(pushSubscriptions)
          .values({ endpoint: input.endpoint, ...owner })
          .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: owner });
        return { ok: true };
      },
    },
    input,
  );
}
