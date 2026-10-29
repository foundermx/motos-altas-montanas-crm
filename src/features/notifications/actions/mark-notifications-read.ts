"use server";

import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/db/client";
import { notifications } from "@/db/schema/notifications";
import { runAction } from "@/lib/actions/run-action";

import { markNotificationsReadSchema } from "../schemas/notification-schema";

/** Own notifications only (filtered by ctx.userId); not audited — it is personal UI state. */
export async function markNotificationsRead(input: unknown) {
  return runAction(
    {
      schema: markNotificationsReadSchema,
      handler: async ({ input, ctx }) => {
        await db
          .update(notifications)
          .set({ readAt: new Date() })
          .where(
            and(
              eq(notifications.tenantId, ctx.tenantId),
              eq(notifications.userId, ctx.userId),
              isNull(notifications.readAt),
              input.id ? eq(notifications.id, input.id) : undefined,
            ),
          );
        return { ok: true };
      },
    },
    input,
  );
}
