import { z } from "zod";

import { userIdSchema, uuidSchema } from "@/lib/validation/common";
import { getParam, type SearchParams } from "@/lib/utils/search-params";

/**
 * URL filters of the Kanban. Invalid values are dropped (never an error page): filters can
 * only *narrow* what the actor already sees, so a bad value is simply ignored.
 */
export const pipelineFiltersSchema = z.object({
  q: z
    .string()
    .trim()
    .max(80)
    .transform((v) => (v === "" ? undefined : v))
    .optional()
    .catch(undefined),
  branchId: uuidSchema.optional().catch(undefined),
  assignedUserId: userIdSchema.optional().catch(undefined),
});
export type PipelineFilters = z.infer<typeof pipelineFiltersSchema>;

export function parsePipelineFilters(sp: SearchParams): PipelineFilters {
  return pipelineFiltersSchema.parse({
    q: getParam(sp, "q"),
    branchId: getParam(sp, "branchId"),
    assignedUserId: getParam(sp, "assignedUserId"),
  });
}
