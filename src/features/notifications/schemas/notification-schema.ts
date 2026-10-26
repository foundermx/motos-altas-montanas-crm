import { z } from "zod";

import { uuidSchema } from "@/lib/validation/common";

/** `id` omitted ⇒ mark every notification of the user as read. */
export const markNotificationsReadSchema = z.object({ id: uuidSchema.optional() });
export type MarkNotificationsReadInput = z.infer<typeof markNotificationsReadSchema>;
