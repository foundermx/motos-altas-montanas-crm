import { z } from "zod";

import { optionalTrimmed, uuidSchema } from "@/lib/validation/common";

export const changeProspectStageSchema = z.object({
  prospectId: uuidSchema,
  stageId: uuidSchema,
  note: optionalTrimmed(500),
});
export type ChangeProspectStageInput = z.infer<typeof changeProspectStageSchema>;
