import { z } from "zod";

import { uuidSchema } from "@/lib/validation/common";

/** approve = «Llegamos a un acuerdo»; reject = the original seller keeps the client. */
export const decideDuplicateRequestSchema = z.object({
  id: uuidSchema,
  decision: z.enum(["approve", "reject"]),
});
export type DecideDuplicateRequestInput = z.infer<typeof decideDuplicateRequestSchema>;
