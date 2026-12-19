"use server";

import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { runAction } from "@/lib/actions/run-action";
import { recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";

import { getMembershipOrThrow } from "../queries/get-membership-or-throw";
import { memberIdSchema, transferPortfolioSchema } from "../schemas/user-schema";
import { assertCanSetMembershipActive } from "../services/membership-rules";
import { getUserWork, transferUserWork } from "../services/transfer-user-work";

/** What a member has in their name, for the preview of a baja or a hand-over. */
export async function loadUserWork(input: unknown) {
  return runAction(
    {
      schema: memberIdSchema,
      permission: "users:set_active",
      handler: async ({ input, ctx }) => {
        const member = await getMembershipOrThrow(ctx, input.id);
        return getUserWork(db, ctx, member.userId);
      },
    },
    input,
  );
}

/** "Pasar cartera" without a baja: same rules, same split and same people who may do a baja. */
export async function transferPortfolio(input: unknown) {
  return runAction(
    {
      schema: transferPortfolioSchema,
      permission: "users:set_active",
      handler: async ({ input, ctx }) => {
        const member = await getMembershipOrThrow(ctx, input.id);
        assertCanSetMembershipActive(ctx, member);
        const moved = await db.transaction(async (tx) => {
          const result = await transferUserWork(
            tx,
            ctx,
            member.userId,
            input.transferTo,
            "portfolio_transferred",
          );
          if (result.prospects === 0 && result.followUps === 0) {
            throw AppError.businessRule(`${member.name} no tiene cartera que pasar`);
          }
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "user.portfolio_transferred",
            entityType: "user",
            entityId: member.userId,
            entityLabel: member.name,
            branchId: member.branchId,
            metadata: {
              transferredTo: input.transferTo,
              transferredToName: result.targetNames.join(", "),
              transferredProspects: result.prospects,
              transferredFollowUps: result.followUps,
            },
          });
          return result;
        });
        revalidatePath("/users", "layout");
        revalidatePath("/prospects");
        revalidatePath("/follow-ups");
        return { prospects: moved.prospects, followUps: moved.followUps };
      },
    },
    input,
  );
}
