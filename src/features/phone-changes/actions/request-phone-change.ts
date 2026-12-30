"use server";

import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { phoneChangeRequests } from "@/db/schema/phone-change-requests";
import { membersWithPermission, notify } from "@/features/notifications/services/notify";
import { getOwnWhatsappPhone } from "@/features/profile/queries/get-own-whatsapp-phone";
import { runAction } from "@/lib/actions/run-action";
import { recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";
import { memberCoversBranch } from "@/lib/permissions/scope";

import { getPendingPhoneChange, isPhoneTakenInTenant } from "../queries/phone-change-lookups";
import { requestPhoneChangeSchema } from "../schemas/phone-change-schema";
import {
  canSetOwnPhoneDirectly,
  PHONE_CHANGE_REQUESTED_KIND,
  phoneChangeNoticeKey,
  samePhone,
} from "../services/phone-rules";

/**
 * A seller who already captured their WhatsApp number asks to change it. Whoever can approve it
 * gets a notification: admins, supervisors and the managers of the seller's branch. No permission
 * gate: it is the actor's own number, and members who may change it directly are turned away.
 */
export async function requestPhoneChange(input: unknown) {
  return runAction(
    {
      schema: requestPhoneChangeSchema,
      handler: async ({ input, ctx }) => {
        const current = await getOwnWhatsappPhone(ctx);
        if (canSetOwnPhoneDirectly(ctx, current)) {
          throw AppError.businessRule("Puedes cambiar tu número directamente en tu perfil");
        }
        if (samePhone(current, input.requestedPhone)) {
          throw AppError.validation("Es el número que ya tienes", {
            requestedPhone: ["Es el número que ya tienes"],
          });
        }
        if (await isPhoneTakenInTenant(ctx, input.requestedPhone)) {
          const message = "Ese número de WhatsApp ya lo tiene otro usuario";
          throw AppError.validation(message, { requestedPhone: [message] });
        }
        if (await getPendingPhoneChange(ctx, ctx.userId)) {
          throw AppError.conflict("Ya enviaste una solicitud; espera a que la resuelvan");
        }

        const members = await membersWithPermission(ctx.tenantId, "users:approve_phone_change");
        const approvers = members.filter(
          (m) => m.userId !== ctx.userId && memberCoversBranch(m, ctx.branchId),
        );

        const row = await db.transaction(async (tx) => {
          const [created] = await tx
            .insert(phoneChangeRequests)
            .values({
              tenantId: ctx.tenantId,
              userId: ctx.userId,
              branchId: ctx.branchId,
              previousPhone: current,
              requestedPhone: input.requestedPhone,
              reason: input.reason ?? null,
            })
            .returning({ id: phoneChangeRequests.id });
          if (!created) throw new Error("insert returned no row");

          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "user.phone_change_requested",
            entityType: "user",
            entityId: ctx.userId,
            entityLabel: ctx.user.name,
            branchId: ctx.branchId,
            metadata: {
              membershipId: ctx.membershipId,
              requestedPhone: input.requestedPhone,
              reason: input.reason ?? null,
            },
          });

          await notify(
            tx,
            ctx.tenantId,
            approvers.map((m) => ({
              userId: m.userId,
              kind: PHONE_CHANGE_REQUESTED_KIND,
              title: `${ctx.user.name} solicita cambiar su WhatsApp`,
              body: `De ${current ?? "—"} a ${input.requestedPhone}${ctx.branchName ? ` (${ctx.branchName})` : ""}.${input.reason ? ` Motivo: ${input.reason}` : ""}`,
              href: "/authorizations#phone-changes-title",
              dedupeKey: phoneChangeNoticeKey(created.id),
            })),
          );
          return created;
        });

        revalidatePath("/profile");
        revalidatePath("/authorizations");
        return { id: row.id };
      },
    },
    input,
  );
}
