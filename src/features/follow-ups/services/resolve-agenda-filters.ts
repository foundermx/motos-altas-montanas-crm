import "server-only";

import { addDays } from "date-fns";

import type { TenantContext } from "@/lib/tenant/types";
import { getParam, type SearchParams } from "@/lib/utils/search-params";
import { calendarDayInZone, tenantTimeZone } from "@/lib/utils/time-zone";

import { agendaFiltersSchema, type AgendaFilters } from "../schemas/follow-up-schema";

import { weekStartOf } from "./bucket-follow-ups";

/**
 * Parses agenda search params and, for the week view, fills the `from`/`to` window in the tenant
 * time zone. Shared by the `/follow-ups` page and the CSV export route so they never diverge.
 * `now` is injected (never `Date.now()` inside a component); the page and route pass `new Date()`.
 */
export function resolveAgendaFilters(
  sp: SearchParams,
  ctx: TenantContext,
  now: Date,
): AgendaFilters {
  const parsed = agendaFiltersSchema.safeParse({
    assignedUserId: getParam(sp, "assignedUserId"),
    status: getParam(sp, "status"),
    view: getParam(sp, "view"),
    date: getParam(sp, "date"),
  });
  const base = parsed.success ? parsed.data : agendaFiltersSchema.parse({});
  if (base.view !== "week") return base;

  const tz = tenantTimeZone(ctx);
  const weekStart = weekStartOf(base.date ? calendarDayInZone(base.date, tz) : now, tz);
  return { ...base, from: weekStart, to: addDays(weekStart, 7) };
}
