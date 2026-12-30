import "server-only";

import { and, eq, inArray } from "drizzle-orm";
import { sendNotification, WebPushError } from "web-push";

import { db } from "@/db/client";
import { memberships } from "@/db/schema/memberships";
import { notifications } from "@/db/schema/notifications";
import { pushSubscriptions } from "@/db/schema/push-subscriptions";
import { env } from "@/lib/env";

/** Public VAPID key for the browser, or null when push is not configured. */
export function pushPublicKey(): string | null {
  return env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY ? env.VAPID_PUBLIC_KEY : null;
}

/**
 * Sends these notifications to every device their recipients turned notices on in. Reads them
 * back from the database, so a notice whose transaction rolled back is never sent. A device the
 * push service no longer knows (404/410: notices blocked, app uninstalled) is forgotten.
 */
export async function sendPush(notificationIds: string[]): Promise<void> {
  const publicKey = pushPublicKey();
  if (!publicKey || !env.VAPID_PRIVATE_KEY || notificationIds.length === 0) return;
  const rows = await db
    .select({
      id: notifications.id,
      title: notifications.title,
      body: notifications.body,
      href: notifications.href,
      subscriptionId: pushSubscriptions.id,
      endpoint: pushSubscriptions.endpoint,
      p256dh: pushSubscriptions.p256dh,
      auth: pushSubscriptions.auth,
    })
    .from(notifications)
    .innerJoin(
      pushSubscriptions,
      and(
        eq(pushSubscriptions.tenantId, notifications.tenantId),
        eq(pushSubscriptions.userId, notifications.userId),
      ),
    )
    .innerJoin(
      memberships,
      and(
        eq(memberships.tenantId, notifications.tenantId),
        eq(memberships.userId, notifications.userId),
        eq(memberships.isActive, true),
      ),
    )
    .where(inArray(notifications.id, notificationIds));
  if (rows.length === 0) return;

  const options = {
    TTL: 24 * 60 * 60,
    vapidDetails: {
      // Push services want an https: or mailto: contact; dev runs on http://localhost.
      subject: env.NEXT_PUBLIC_APP_URL.replace(/^http:/, "https:"),
      publicKey,
      privateKey: env.VAPID_PRIVATE_KEY,
    },
  };
  const gone: string[] = [];
  await Promise.all(
    rows.map(async (r) => {
      try {
        await sendNotification(
          { endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } },
          JSON.stringify({ id: r.id, title: r.title, body: r.body, href: r.href }),
          options,
        );
      } catch (error) {
        if (error instanceof WebPushError && [404, 410].includes(error.statusCode)) {
          gone.push(r.subscriptionId);
        } else {
          console.error("[push] send failed", error);
        }
      }
    }),
  );
  if (gone.length > 0) {
    await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, gone));
  }
}
