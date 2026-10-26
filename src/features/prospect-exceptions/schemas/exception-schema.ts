import { z } from "zod";

import { optionalTrimmed, uuidSchema } from "@/lib/validation/common";

export const requestProspectExceptionSchema = z.object({ reason: optionalTrimmed(500) });
export type RequestProspectExceptionInput = z.infer<typeof requestProspectExceptionSchema>;

export const decideProspectExceptionSchema = z.object({
  id: uuidSchema,
  decision: z.enum(["approve", "reject"]),
});
export type DecideProspectExceptionInput = z.infer<typeof decideProspectExceptionSchema>;
