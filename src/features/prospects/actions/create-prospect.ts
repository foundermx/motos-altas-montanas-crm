"use server";

import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { prospects } from "@/db/schema/prospects";
import { getBranchOptions } from "@/features/branches/queries/get-branches";
import {
  assertCatalogItem,
  getDefaultStage,
  getStageOrThrow,
} from "@/features/catalogs/queries/get-catalog-options";
import { assertProductsOfTenant } from "@/features/products/queries/get-product-options";
import {
  consumeException,
  getCreationGate,
  overdueMessage,
} from "@/features/prospect-exceptions/services/creation-gate";
import { blockedAssigneeAudit } from "@/features/prospect-exceptions/services/blocked-assignee";
import { assertAssignable } from "@/features/users/queries/get-assignable-users";
import { recordActivity } from "@/lib/audit";
import { runAction } from "@/lib/actions/run-action";
import { AppError } from "@/lib/errors/app-error";
import { canAccessBranch, getDataScope } from "@/lib/permissions/scope";
import { fullName } from "@/lib/utils/format";
import { normalizePhone } from "@/lib/utils/phone";
import { tenantTimeZone } from "@/lib/utils/time-zone";

import { createProspectSchema } from "../schemas/prospect-schema";
import { allocateProspectFolio } from "../services/allocate-folio";
import { assertNoDuplicateProspect } from "../services/assert-no-duplicates";
import { CANCELLED_CATEGORY } from "../services/cancel-rules";
import { conversionBlocker, CONVERTED_CATEGORY } from "../services/convert-rules";
import { commercialColumns } from "../services/prospect-fields";
import { assertPurchaseDateNotPast } from "../services/purchase-date";
import { replaceProductLines } from "../services/save-product-lines";
import { initialLastContactAt } from "../services/stage-history-rules";

export async function createProspect(input: unknown) {
  return runAction(
    {
      schema: createProspectSchema,
      permission: "prospects:create",
      handler: async ({ input, ctx }) => {
        const scope = getDataScope(ctx);

        // Sellers with overdue follow-ups are blocked unless an exception was approved.
        const gate = await getCreationGate(ctx);
        if (gate.kind === "blocked") throw AppError.businessRule(overdueMessage(gate.overdue));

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

        const blockedAssignee = await blockedAssigneeAudit(ctx, assignee);
        assertPurchaseDateNotPast(input.expectedPurchaseDate, null, tenantTimeZone(ctx));

        // Stage: explicit active stage or the tenant default.
        const stage = input.stageId
          ? await getStageOrThrow(ctx, input.stageId)
          : await getDefaultStage(ctx);
        if (!stage.isActive) throw AppError.businessRule("La etapa seleccionada está inactiva");
        if (stage.category === CANCELLED_CATEGORY) {
          throw AppError.validation("Un prospecto nuevo no puede iniciar cancelado", {
            stageId: ["Elige otra etapa inicial"],
          });
        }

        if (input.contactMethodId)
          await assertCatalogItem(ctx, "contact_method", input.contactMethodId);
        await assertCatalogItem(ctx, "lead_source", input.sourceId);
        await assertProductsOfTenant(
          ctx,
          input.products.map((l) => l.productId),
        );
        const commercial = commercialColumns(input);
        const saleBlocker =
          stage.category === CONVERTED_CATEGORY ? conversionBlocker(commercial) : null;
        if (saleBlocker) throw AppError.businessRule(saleBlocker, { stageId: [saleBlocker] });
        if (commercial.financingCompanyId) {
          await assertCatalogItem(ctx, "financing_company", commercial.financingCompanyId);
        }

        const now = new Date();
        const label = fullName(input.firstName, input.lastName);
        const phoneNormalized = normalizePhone(input.phone);

        const prospect = await db.transaction(async (tx) => {
          await assertNoDuplicateProspect(tx, ctx, {
            phone: input.phone,
            phoneNormalized,
            firstName: input.firstName,
            lastName: input.lastName ?? null,
            confirmDuplicateName: input.confirmDuplicateName,
          });
          const folio = await allocateProspectFolio(tx, ctx.tenantId);

          const [row] = await tx
            .insert(prospects)
            .values({
              tenantId: ctx.tenantId,
              branchId,
              assignedUserId,
              stageId: stage.id,
              folio,
              firstName: input.firstName,
              lastName: input.lastName ?? null,
              phone: input.phone,
              phoneNormalized,
              email: input.email ?? null,
              contactMethodId: input.contactMethodId ?? null,
              sourceId: input.sourceId,
              ...commercial,
              notes: input.notes ?? null,
              stageChangedAt: now,
              convertedAt: stage.category === CONVERTED_CATEGORY ? now : null,
              lastContactAt: initialLastContactAt(stage.category, now),
              createdByUserId: ctx.userId,
            })
            .returning({ id: prospects.id });
          if (!row) throw new Error("insert returned no row");
          await replaceProductLines(tx, ctx.tenantId, row.id, input.products);

          if (gate.kind === "exception") {
            const consumed = await consumeException(tx, ctx, gate.exceptionId, row.id);
            if (!consumed) throw AppError.businessRule(overdueMessage(gate.overdue));
          }

          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "prospect.created",
            entityType: "prospect",
            entityId: row.id,
            entityLabel: label,
            branchId,
            ...(blockedAssignee ? { changes: blockedAssignee.changes } : {}),
            metadata: {
              ...blockedAssignee?.metadata,
              branchName: branch.name,
              stageId: stage.id,
              stageName: stage.name,
              assignedUserId,
              assignedUserName: assignee?.name ?? null,
              folio,
              productId: commercial.productId,
              products: input.products,
              temperature: commercial.temperature,
              ...(gate.kind === "exception"
                ? { exceptionId: gate.exceptionId, overdueCount: gate.overdue }
                : {}),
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
