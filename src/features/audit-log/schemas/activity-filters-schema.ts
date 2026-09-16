import { z } from "zod";

import { userIdSchema } from "@/lib/validation/common";
import { getParam, type SearchParams } from "@/lib/utils/search-params";

import { ACTIVITY_ACTIONS, ACTIVITY_ENTITY_TYPES } from "../action-labels";

export const ACTIVITY_PAGE_SIZE = 50;

/** Sentinel for "actions without an actor" (seed/system) in the actor filter. */
export const SYSTEM_ACTOR = "system";

const isoDay = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida")
  .refine((v) => !Number.isNaN(Date.parse(v)), "Fecha inválida");

/**
 * URL filters for the activity log. Every field is optional and falls back individually
 * (`.catch`) so a malformed param never breaks the page — it is simply ignored.
 */
export const activityFiltersSchema = z.object({
  entityType: z.enum(ACTIVITY_ENTITY_TYPES).optional().catch(undefined),
  action: z.enum(ACTIVITY_ACTIONS).optional().catch(undefined),
  actorUserId: z
    .union([z.literal(SYSTEM_ACTOR), userIdSchema])
    .optional()
    .catch(undefined),
  /** Inclusive day bounds as `YYYY-MM-DD` (local dates from the date inputs). */
  from: isoDay.optional().catch(undefined),
  to: isoDay.optional().catch(undefined),
  q: z.string().trim().max(120).optional().catch(undefined),
  page: z.coerce.number().int().min(1).catch(1),
});

export type ActivityFilters = z.output<typeof activityFiltersSchema>;

/** Parses `searchParams` (Server Component) into validated filters. Empty strings are dropped. */
export function parseActivityFilters(sp: SearchParams): ActivityFilters {
  const raw: Record<string, string | undefined> = {};
  for (const key of ["entityType", "action", "actorUserId", "from", "to", "q", "page"] as const) {
    const v = getParam(sp, key);
    if (v !== undefined && v !== "") raw[key] = v;
  }
  return activityFiltersSchema.parse(raw);
}
