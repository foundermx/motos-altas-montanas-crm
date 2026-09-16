import "server-only";

import { revalidatePath } from "next/cache";

/** Routes that render follow-ups: the agenda and the prospect detail. */
export function revalidateFollowUpPaths(prospectId: string): void {
  revalidatePath("/follow-ups");
  revalidatePath(`/prospects/${prospectId}`);
}
