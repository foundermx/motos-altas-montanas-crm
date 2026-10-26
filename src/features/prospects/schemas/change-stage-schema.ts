import { z } from "zod";

import { optionalTrimmed, uuidSchema } from "@/lib/validation/common";

export const changeProspectStageSchema = z.object({
  prospectId: uuidSchema,
  stageId: uuidSchema,
  note: optionalTrimmed(500),
  /** Required when the target stage cancels the lead (see `cancel-rules.ts`). */
  lostReason: optionalTrimmed(1000),
});
export type ChangeProspectStageInput = z.infer<typeof changeProspectStageSchema>;
