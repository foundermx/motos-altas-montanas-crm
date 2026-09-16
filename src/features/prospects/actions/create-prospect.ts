"use server";

import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { prospectProducts, prospects } from "@/db/schema/prospects";
import { getBranchOptions } from "@/features/branches/queries/get-branches";
import {
  assertCatalogItem,
  getDefaultStage,
  getStageOrThrow,
} from "@/features/catalogs/queries/get-catalog-options";
import { assertProductsBelongToTenant } from "@/features/products/queries/get-product-options";
import { assertAssignable } from "@/features/users/queries/get-assignable-users";
import { recordActivity } from "@/lib/audit";
import { runAction } from "@/lib/actions/run-action";
import { AppError } from "@/lib/errors/app-error";
import { canAccessBranch, getDataScope } from "@/lib/permissions/scope";
import { fullName } from "@/lib/utils/format";

import { createProspectSchema } from "../schemas/prospect-schema";

export async function createProspect(input: unknown) {
  return runAction(
    {
      schema: createProspectSchema,
      permission: "prospects:create",
      handler: async ({ input, ctx }) => {
        const scope = getDataScope(ctx);

        // Branch: tenant-wide roles choose; branch-scoped roles are pinned to their own branch.
        const branchId = scope.kind === "tenant" ? input.branchId : scope.branchId;
        if (!branchId) {
          throw AppError.validation("Selecciona una sucursal", {
            branchId: ["Sucursal requerida"],
          });
        }
        if (scope.kind !== "tenant" && input.branchId && input.branchId !== branchId) {
          throw AppError.notFound("Sucursal");
        }
        if (!canAccessBranch(ctx, branchId)) throw AppError.notFound("Sucursal");
        const branchOptions = await getBranchOptions(ctx);
        const branch = branchOptions.find((b) => b.id === branchId);
        if (!branch) {
          throw AppError.validation("Sucursal inválida", {
            branchId: ["Sucursal inválida o inactiva"],
          });
        }

        // Assignee: sellers are always self-assigned; other roles pick from assignable members.
        let assignedUserId: string | null;
        if (scope.kind === "own") {
          if (input.assignedUserId && input.assignedUserId !== ctx.userId) {
            throw AppError.validation("Responsable inválido", {
              assignedUserId: ["Solo puedes asignarte prospectos a ti mismo"],
            });
          }
          assignedUserId = ctx.userId;
        } else {
          assignedUserId = input.assignedUserId ?? null;
        }
        const assignee = assignedUserId
          ? await assertAssignable(ctx, assignedUserId, branchId)
          : null;

        // Stage: explicit active stage or the tenant default.
        const stage = input.stageId
          ? await getStageOrThrow(ctx, input.stageId)
          : await getDefaultStage(ctx);
        if (!stage.isActive) throw AppError.businessRule("La etapa seleccionada está inactiva");

        if (input.contactMethodId)
          await assertCatalogItem(ctx, "contact_method", input.contactMethodId);
        if (input.sourceId) await assertCatalogItem(ctx, "lead_source", input.sourceId);
        await assertProductsBelongToTenant(ctx, input.productIds);

        const now = new Date();
        const label = fullName(input.firstName, input.lastName);

        const prospect = await db.transaction(async (tx) => {
          const [row] = await tx
            .insert(prospects)
            .values({
              tenantId: ctx.tenantId,
              branchId,
              assignedUserId,
              stageId: stage.id,
              firstName: input.firstName,
              lastName: input.lastName ?? null,
              phone: input.phone ?? null,
              email: input.email ?? null,
              contactMethodId: input.contactMethodId ?? null,
              sourceId: input.sourceId ?? null,
              notes: input.notes ?? null,
              stageChangedAt: now,
              convertedAt: stage.category === "converted" ? now : null,
              createdByUserId: ctx.userId,
            })
            .returning({ id: prospects.id });
          if (!row) throw new Error("insert returned no row");

          if (input.productIds.length > 0) {
            await tx.insert(prospectProducts).values(
              input.productIds.map((productId, index) => ({
                tenantId: ctx.tenantId,
                prospectId: row.id,
                productId,
                isPrimary: index === 0,
              })),
            );
          }

          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "prospect.created",
            entityType: "prospect",
            entityId: row.id,
            entityLabel: label,
            branchId,
            metadata: {
              branchName: branch.name,
              stageId: stage.id,
              stageName: stage.name,
              assignedUserId,
              assignedUserName: assignee?.name ?? null,
              productIds: input.productIds,
            },
          });
          return row;
        });

        revalidatePath("/prospects");
        revalidatePath("/pipeline");
        return { id: prospect.id };
      },
    },
    input,
  );
}
