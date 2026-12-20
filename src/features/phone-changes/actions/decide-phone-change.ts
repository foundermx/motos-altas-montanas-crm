"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { memberships } from "@/db/schema/memberships";
import { notifications } from "@/db/schema/notifications";
import { phoneChangeRequests } from "@/db/schema/phone-change-requests";
import { notify } from "@/features/notifications/services/notify";
import { runAction } from "@/lib/actions/run-action";
import { diffChanges, recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";
import { memberCoversBranch } from "@/lib/permissions/scope";

import { isPhoneTakenInTenant } from "../queries/phone-change-lookups";
import { decidePhoneChangeSchema } from "../schemas/phone-change-schema";
import {
  PHONE_CHANGE_REQUESTED_KIND,
  phoneChangeNoticeKey,
  resolvedPhoneChangeNotice,
} from "../services/phone-rules";

/** Approve (the requested number replaces the member's WhatsApp) or reject a phone change. */
export async function decidePhoneChange(input: unknown) {
  return runAction(
    {
      schema: decidePhoneChangeSchema,
      permission: "users:approve_phone_change",
      handler: async ({ input, ctx }) => {
        const t = phoneChangeRequests;
        const [request] = await db
          .select({
            id: t.id,
            status: t.status,
            userId: t.userId,
            branchId: t.branchId,
            requestedPhone: t.requestedPhone,
            requesterName: users.name,
            currentPhone: memberships.whatsappPhone,
            membershipId: memberships.id,
          })
          .from(t)
          .innerJoin(users, eq(users.id, t.userId))
          .innerJoin(
            memberships,
            and(eq(memberships.tenantId, t.tenantId), eq(memberships.userId, t.userId)),
          )
          .where(and(eq(t.id, input.id), eq(t.tenantId, ctx.tenantId)))
          .limit(1);
        // Out of scope ⇒ NOT_FOUND: a branch manager can't decide (or detect) another branch's.
        if (!request || !memberCoversBranch(ctx, request.branchId)) {
          throw AppError.notFound("Solicitud");
        }
        if (request.userId === ctx.userId) {
          throw AppError.businessRule("No puedes resolver tu propia solicitud");
        }
        if (request.status !== "pending") {
          throw AppError.businessRule("La solicitud ya fue resuelta");
        }

        const approve = input.decision === "approve";
        if (approve && (await isPhoneTakenInTenant(ctx, request.requestedPhone, request.userId))) {
          throw AppError.conflict(
            "Ese número de WhatsApp ya lo tiene otro usuario; rechaza la solicitud",
          );
        }
        const now = new Date();

        await db.transaction(async (tx) => {
          const updated = await tx
            .update(t)
            .set({
              status: approve ? "approved" : "rejected",
              decidedByUserId: ctx.userId,
              decidedAt: now,
            })
            .where(and(eq(t.id, request.id), eq(t.tenantId, ctx.tenantId), eq(t.status, "pending")))
            .returning({ id: t.id });
          if (updated.length === 0) throw AppError.businessRule("La solicitud ya fue resuelta");

          if (approve) {
            await tx
              .update(memberships)
              .set({ whatsappPhone: request.requestedPhone })
              .where(
                and(
                  eq(memberships.id, request.membershipId),
                  eq(memberships.tenantId, ctx.tenantId),
                ),
              );
          }

          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: approve ? "user.phone_change_approved" : "user.phone_change_rejected",
            entityType: "user",
            entityId: request.userId,
            entityLabel: request.requesterName,
            branchId: request.branchId,
            metadata: {
              membershipId: request.membershipId,
              requestedPhone: request.requestedPhone,
            },
            changes: approve
              ? diffChanges(
                  { whatsappPhone: request.currentPhone },
                  { whatsappPhone: request.requestedPhone },
                  ["whatsappPhone"],
                )
              : undefined,
          });

          // The approvers' notice of this request now tells how it ended; read for the decider.
          const resolved = resolvedPhoneChangeNotice({
            requesterName: request.requesterName,
            deciderName: ctx.user.name,
            approved: approve,
            requestedPhone: request.requestedPhone,
          });
          await tx
            .update(notifications)
            .set({
              title: resolved.title,
              body: resolved.body,
              readAt: sql`case when ${notifications.userId} = ${ctx.userId}
                then coalesce(${notifications.readAt}, ${now.toISOString()}::timestamptz)
                else ${notifications.readAt} end`,
            })
            .where(
              and(
                eq(notifications.tenantId, ctx.tenantId),
                eq(notifications.kind, PHONE_CHANGE_REQUESTED_KIND),
                eq(notifications.dedupeKey, phoneChangeNoticeKey(request.id)),
              ),
            );

          await notify(tx, ctx.tenantId, [
            {
              userId: request.userId,
              kind: approve ? "phone_change_approved" : "phone_change_rejected",
              title: approve
                ? "Se aprobó el cambio de tu WhatsApp"
                : "Se rechazó el cambio de tu WhatsApp",
              body: approve
                ? `Aprobó ${ctx.user.name}. Tu número ahora es ${request.requestedPhone}.`
                : `Resolvió ${ctx.user.name}. Conservas tu número actual.`,
              href: "/profile",
            },
          ]);
        });

        revalidatePath("/authorizations");
        revalidatePath("/profile");
        revalidatePath("/users");
        return { id: request.id };
      },
    },
    input,
  );
}
