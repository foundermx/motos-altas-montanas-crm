import { z } from "zod";

import { leadTemperatureEnum } from "@/db/schema/prospects";
import { getParam, type SearchParams } from "@/lib/utils/search-params";
import { paginationSchema, periodPresetSchema, uuidSchema } from "@/lib/validation/common";

/**
 * URL → filters for the prospects list (M04D). Every field is lenient: an invalid value in the
 * URL is ignored (never a 500), the server query then applies scope on top of these filters.
 */

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** `YYYY-MM-DD` parsed as a *local* calendar day (not UTC midnight) so "today" means today. */
export const dateOnlySchema = z
  .union([z.date(), z.string().trim().regex(DATE_ONLY)])
  .transform((v, ctx) => {
    if (v instanceof Date) return v;
    const [y, m, d] = v.split("-").map(Number) as [number, number, number];
    const date = new Date(y, m - 1, d);
    // Reject calendar overflow ("2026-13-45" would silently roll over).
    if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) {
      ctx.addIssue({ code: "custom", message: "Fecha inválida" });
      return z.NEVER;
    }
    return date;
  })
  .refine((d) => !Number.isNaN(d.getTime()), "Fecha inválida");

const optionalUuid = uuidSchema.optional().catch(undefined);

const emptyToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

export const prospectSortFieldSchema = z.enum([
  "nextFollowUpAt",
  "lastContactAt",
  "createdAt",
  "stageChangedAt",
  "name",
  "temperature",
  "stage",
]);
export type ProspectSortField = z.infer<typeof prospectSortFieldSchema>;

export const sortDirectionSchema = z.enum(["asc", "desc"]);
export type SortDirection = z.infer<typeof sortDirectionSchema>;

/** `assignedUserId` value for leads without a seller: old ones, or whose seller was dismissed. */
export const UNASSIGNED = "none";

export const prospectFiltersSchema = z.object({
  q: z.preprocess(emptyToUndefined, z.string().trim().min(1).max(120).optional().catch(undefined)),
  branchId: z.preprocess(emptyToUndefined, optionalUuid),
  /** Better Auth user ids are opaque strings. Validated against scope in the query. */
  assignedUserId: z.preprocess(
    emptyToUndefined,
    z.string().trim().min(1).max(64).optional().catch(undefined),
  ),
  stageId: z.preprocess(emptyToUndefined, optionalUuid),
  productId: z.preprocess(emptyToUndefined, optionalUuid),
  temperature: z.preprocess(
    emptyToUndefined,
    z.enum(leadTemperatureEnum.enumValues).optional().catch(undefined),
  ),
  /** `1`: open leads without contact for more than `UNTOUCHED_DAYS` ("sin tocar"). */
  untouched: z.preprocess(emptyToUndefined, z.literal("1").optional().catch(undefined)),
  /** `1`: only leads still being worked (not sold, not lost): what "Prospectos activos" counts. */
  open: z.preprocess(emptyToUndefined, z.literal("1").optional().catch(undefined)),
  period: z.preprocess(emptyToUndefined, periodPresetSchema.optional().catch(undefined)),
  from: z.preprocess(emptyToUndefined, dateOnlySchema.optional().catch(undefined)),
  to: z.preprocess(emptyToUndefined, dateOnlySchema.optional().catch(undefined)),
  page: paginationSchema.shape.page.catch(1),
  pageSize: paginationSchema.shape.pageSize.catch(25),
  sort: z.preprocess(emptyToUndefined, prospectSortFieldSchema.catch("nextFollowUpAt")),
  dir: z.preprocess(emptyToUndefined, sortDirectionSchema.catch("asc")),
});

export type ProspectFilters = z.infer<typeof prospectFiltersSchema>;

export const DEFAULT_PROSPECT_FILTERS: ProspectFilters = {
  q: undefined,
  branchId: undefined,
  assignedUserId: undefined,
  stageId: undefined,
  productId: undefined,
  temperature: undefined,
  untouched: undefined,
  open: undefined,
  period: undefined,
  from: undefined,
  to: undefined,
  page: 1,
  pageSize: 25,
  // What is due first goes first; leads without a follow-up close the list.
  sort: "nextFollowUpAt",
  dir: "asc",
};

/** Query-string keys understood by the list (kept in one place for the filters bar + links). */
export const PROSPECT_FILTER_KEYS = [
  "q",
  "branchId",
  "assignedUserId",
  "stageId",
  "productId",
  "temperature",
  "untouched",
  "open",
  "period",
  "from",
  "to",
  "page",
  "pageSize",
  "sort",
  "dir",
] as const;

/** Parses raw `searchParams` (Next: `Record<string, string | string[] | undefined>`). Never throws. */
export function parseProspectFilters(searchParams: SearchParams): ProspectFilters {
  const raw: Record<string, string | undefined> = {};
  for (const key of PROSPECT_FILTER_KEYS) raw[key] = getParam(searchParams, key);
  const parsed = prospectFiltersSchema.safeParse(raw);
  return parsed.success ? parsed.data : DEFAULT_PROSPECT_FILTERS;
}

/** Whether the user applied any narrowing filter (used to pick the right empty state). */
export function hasActiveProspectFilters(filters: ProspectFilters): boolean {
  return Boolean(
    filters.q ||
    filters.branchId ||
    filters.assignedUserId ||
    filters.stageId ||
    filters.productId ||
    filters.temperature ||
    filters.untouched ||
    filters.period ||
    filters.from ||
    filters.to,
  );
}
