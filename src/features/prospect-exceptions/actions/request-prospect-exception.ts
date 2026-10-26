"use server";

import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { prospectCreationExceptions } from "@/db/schema/prospect-creation-exceptions";
import { membersWithPermission, notify } from "@/features/notifications/services/notify";
import { runAction } from "@/lib/actions/run-action";
import { recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";
import { isBranchScopedRole } from "@/lib/permissions/roles";

import { requestProspectExceptionSchema } from "../schemas/exception-schema";
import { getCreationGate } from "../services/creation-gate";

/**
 * A seller blocked by overdue follow-ups asks to register one prospect. Authorizers get a
 * notification to approve it; the seller's branch managers are told the seller has overdue work.
 */
export async function requestProspectException(input: unknown) {
  return runAction(
    {
      schema: requestProspectExceptionSchema,
      permission: "prospects:create",
      handler: async ({ input, ctx }) => {
        const gate = await getCreationGate(ctx);
        if (gate.kind === "open") {
          throw AppError.businessRule(
            "No tienes seguimientos vencidos; puedes registrar el prospecto",
          );
        }
        if (gate.kind === "exception") {
          throw AppError.businessRule(
            "Ya tienes una autorización vigente para registrar un prospecto",
          );
        }
        if (gate.pendingRequest) {
          throw AppError.conflict("Ya enviaste una solicitud; espera a que la autoricen");
        }

        const [authorizers, branchMembers] = await Promise.all([
          membersWithPermission(ctx.tenantId, "prospects:authorize_exception"),
          ctx.branchId
            ? membersWithPermission(ctx.tenantId, "prospects:assign", { branchId: ctx.branchId })
            : Promise.resolve([]),
        ]);
        // Branch-scoped members who can assign prospects = the branch's managers.
        const branchManagers = branchMembers.filter(
          (m) => isBranchScopedRole(m.role) && m.userId !== ctx.userId,
        );

        const pendingLabel =
          gate.overdue === 1 ? "1 seguimiento vencido" : `${gate.overdue} seguimientos vencidos`;

        const row = await db.transaction(async (tx) => {
          const [created] = await tx
            .insert(prospectCreationExceptions)
            .values({
              tenantId: ctx.tenantId,
              sellerUserId: ctx.userId,
              branchId: ctx.branchId,
              reason: input.reason ?? null,
              overdueCount: gate.overdue,
            })
            .returning({ id: prospectCreationExceptions.id });
          if (!created) throw new Error("insert returned no row");

          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "prospect_exception.requested",
            entityType: "prospect_exception",
            entityId: created.id,
            entityLabel: ctx.user.name,
            branchId: ctx.branchId,
            metadata: { overdueCount: gate.overdue, reason: input.reason ?? null },
          });

          await notify(tx, ctx.tenantId, [
            ...authorizers
              .filter((m) => m.userId !== ctx.userId)
              .map((m) => ({
                userId: m.userId,
                kind: "exception_requested" as const,
                title: `${ctx.user.name} solicita registrar un prospecto`,
                body: `Tiene ${pendingLabel}${ctx.branchName ? ` (${ctx.branchName})` : ""}.${input.reason ? ` Motivo: ${input.reason}` : ""}`,
                href: "/authorizations",
              })),
            ...branchManagers.map((m) => ({
              userId: m.userId,
              kind: "prospect_blocked" as const,
              title: `${ctx.user.name} tiene ${pendingLabel}`,
              body: "Intentó registrar un prospecto y solicitó autorización.",
              href: "/follow-ups",
            })),
          ]);
          return created;
        });

        revalidatePath("/prospects/new");
        revalidatePath("/authorizations");
        return { id: row.id };
      },
    },
    input,
  );
}
