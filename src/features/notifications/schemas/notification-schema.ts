import { z } from "zod";

import { uuidSchema } from "@/lib/validation/common";

/** `id` omitted ⇒ mark every notification of the user as read. */
export const markNotificationsReadSchema = z.object({ id: uuidSchema.optional() });
export type MarkNotificationsReadInput = z.infer<typeof markNotificationsReadSchema>;

/**
 * Push services of the browsers we support (Chrome/Edge/Android, Firefox, Safari/iOS). The server
 * posts to this URL, so anything else is refused: no requests to arbitrary hosts.
 */
const PUSH_SERVICE =
  /^https:\/\/([a-z0-9-]+\.)*(googleapis\.com|mozilla\.com|push\.apple\.com|notify\.windows\.com)\//;

/** What `PushSubscription.toJSON()` returns in the browser. */
export const pushSubscriptionSchema = z.object({
  endpoint: z.url().max(1000).regex(PUSH_SERVICE, "Servicio de notificaciones no reconocido"),
  keys: z.object({
    p256dh: z.string().min(1).max(200),
    auth: z.string().min(1).max(100),
  }),
});
