import { isValid, parseISO } from "date-fns";
import { z } from "zod";

import { getDataScope, resolveBranchFilter } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";
import { resolvePeriod, type DateRange } from "@/lib/utils/date-range";
import { tenantTimeZone } from "@/lib/utils/time-zone";
import { getParam, type SearchParams } from "@/lib/utils/search-params";
import { periodPresetSchema, type PeriodPreset } from "@/lib/validation/common";

/** `yyyy-MM-dd` from an `<input type="date">`, parsed as a *local* calendar day (never UTC-shifted). */
const dayParamSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .transform((v) => parseISO(v))
  .refine((d) => isValid(d), { message: "Fecha inválida" });

/** Ids from the URL: invalid values are dropped, never rejected (the UI simply ignores them). */
const lenient = <T>(schema: z.ZodType<T>) =>
  z.unknown().transform((v): T | null => {
    const r = schema.safeParse(v);
    return r.success ? r.data : null;
  });

/**
 * Raw dashboard filters coming from the URL. Parsing is lenient on purpose: a corrupted
 * query string degrades to the defaults instead of erroring the whole page.
 */
export const dashboardFiltersSchema = z.object({
  period: lenient(periodPresetSchema).transform((v) => v ?? "month"),
  from: lenient(dayParamSchema),
  to: lenient(dayParamSchema),
  branchId: lenient(z.uuid()),
  assignedUserId: lenient(z.string().trim().min(1).max(64)),
});

export type DashboardFiltersInput = z.infer<typeof dashboardFiltersSchema>;

export function parseDashboardFilters(sp: SearchParams): DashboardFiltersInput {
  return dashboardFiltersSchema.parse({
    period: getParam(sp, "period"),
    from: getParam(sp, "from"),
    to: getParam(sp, "to"),
    branchId: getParam(sp, "branchId"),
    assignedUserId: getParam(sp, "assignedUserId"),
  });
}

/**
 * Effective, scope-narrowed filters used by every dashboard query.
 * - `range` always resolved (defaults to the current month).
 * - `branchId` only honored for tenant-wide roles (`resolveBranchFilter`).
 * - `assignedUserId` pinned to self for sellers; for managers only accepted when it is one of
 *   the users they may see (`allowedUserIds`).
 */
export type DashboardFilters = {
  period: PeriodPreset;
  range: DateRange;
  branchId: string | null;
  assignedUserId: string | null;
};

/** Longest custom period the dashboard will aggregate (keeps bucket series bounded). */
export const MAX_RANGE_DAYS = 366;

function clampRange(range: DateRange): DateRange {
  const maxMs = MAX_RANGE_DAYS * 24 * 60 * 60 * 1000;
  if (range.to.getTime() - range.from.getTime() <= maxMs) return range;
  return { from: new Date(range.to.getTime() - maxMs), to: range.to };
}

export function resolveDashboardFilters(
  ctx: TenantContext,
  input: DashboardFiltersInput,
  allowedUserIds: readonly string[],
  now: Date = new Date(),
): DashboardFilters {
  const scope = getDataScope(ctx);
  // Order the custom bounds before resolving so an inverted pair keeps full calendar days.
  const inverted = input.from && input.to && input.from > input.to;
  const range = clampRange(
    resolvePeriod(
      input.period,
      inverted ? { from: input.to, to: input.from } : { from: input.from, to: input.to },
      now,
      tenantTimeZone(ctx),
    ),
  );

  let assignedUserId: string | null = null;
  if (scope.kind === "own") assignedUserId = scope.userId;
  else if (input.assignedUserId && allowedUserIds.includes(input.assignedUserId)) {
    assignedUserId = input.assignedUserId;
  }

  return {
    period: input.period,
    range,
    // Branch/own scopes are pinned by scopeCondition already; only tenant scope may narrow by branch.
    branchId: scope.kind === "tenant" ? resolveBranchFilter(ctx, input.branchId) : null,
    assignedUserId,
  };
}

/** Stable string used as Suspense key / cache key for a set of filters. */
export function dashboardFiltersKey(f: DashboardFilters): string {
  return [
    f.period,
    f.range.from.toISOString(),
    f.range.to.toISOString(),
    f.branchId ?? "",
    f.assignedUserId ?? "",
  ].join("|");
}
