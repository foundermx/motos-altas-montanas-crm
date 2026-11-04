"use server";

import { runAction } from "@/lib/actions/run-action";

import { findProspectDuplicates } from "../queries/find-prospect-duplicates";
import { checkProspectDuplicatesSchema } from "../schemas/prospect-schema";
import { describeMatch } from "../services/assert-no-duplicates";

/** Immediate feedback while filling the form; the create/update actions re-check on save. */
export async function checkProspectDuplicates(input: unknown) {
  return runAction(
    {
      schema: checkProspectDuplicatesSchema,
      permission: "prospects:view",
      handler: async ({ input, ctx }) => {
        const dup = await findProspectDuplicates(ctx, input, { excludeId: input.excludeId });
        return {
          phone: dup.phone ? describeMatch(ctx, dup.phone) : null,
          name: dup.name.map((m) => describeMatch(ctx, m)),
        };
      },
    },
    input,
  );
}
