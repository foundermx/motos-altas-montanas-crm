"use server";

import { pickCreationAssignee } from "../services/assignee-rules";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { interactions } from "@/db/schema/interactions";
import { prospects } from "@/db/schema/prospects";
import { getBranchOptions } from "@/features/branches/queries/get-branches";
import {
  assertCatalogItem,
  getDefaultStage,
  getStageOrThrow,
} from "@/features/catalogs/queries/get-catalog-options";
import { getCatalogLabels } from "@/features/interactions/queries/get-interaction-or-throw";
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
import { assertCan } from "@/lib/permissions/can";
import { canAccessBranch, getDataScope } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";
import { fullName } from "@/lib/utils/format";
import { normalizePhone } from "@/lib/utils/phone";
import { tenantTimeZone } from "@/lib/utils/time-zone";

import { createProspectSchema, type CreateProspectInput } from "../schemas/prospect-schema";
import { allocateProspectFolio } from "../services/allocate-folio";
import { assertNoDuplicateProspect, homonymLabel } from "../services/assert-no-duplicates";
import { CANCELLED_CATEGORY } from "../services/cancel-rules";
import { conversionBlocker, CONVERTED_CATEGORY } from "../services/convert-rules";
import { commercialColumns } from "../services/prospect-fields";
import { assertPurchaseDateInRange } from "../services/purchase-date";
import { replaceProductLines } from "../services/save-product-lines";
import {
  FIRST_INTERACTION_OUTCOME_REQUIRED,
  FIRST_INTERACTION_TYPE_REQUIRED,
  initialLastContactAt,
  needsFirstInteraction,
  NEW_CATEGORY,
  NO_CONTACT_OUTCOME_MESSAGE,
} from "../services/stage-history-rules";

/** The first contact of a lead registered past Nuevo: type and outcome, both of this tenant. */
async function assertFirstInteraction(ctx: TenantContext, input: CreateProspectInput) {
  const typeId = input.firstInteractionTypeId;
  const outcomeId = input.firstInteractionOutcomeId;
  if (!typeId || !outcomeId) {
    throw AppError.validation("Registra la primera interacción con el prospecto", {
      ...(typeId ? {} : { firstInteractionTypeId: [FIRST_INTERACTION_TYPE_REQUIRED] }),
      ...(outcomeId ? {} : { firstInteractionOutcomeId: [FIRST_INTERACTION_OUTCOME_REQUIRED] }),
    });
  }
  assertCan(ctx, "interactions:create");
  await assertCatalogItem(ctx, "interaction_type", typeId);
  const outcome = await assertCatalogItem(ctx, "interaction_outcome", outcomeId);
  // A lead registered past Nuevo was contacted: "No contestó" (outcome → Nuevo) does not say so.
  if (outcome.stageId && (await getStageOrThrow(ctx, outcome.stageId)).category === NEW_CATEGORY) {
    throw AppError.validation(NO_CONTACT_OUTCOME_MESSAGE, {
      firstInteractionOutcomeId: [NO_CONTACT_OUTCOME_MESSAGE],
    });
  }
  const labels = await getCatalogLabels(ctx, [typeId, outcomeId]);
  return {
    typeId,
    outcomeId,
    typeLabel: labels.get(typeId) ?? "Interacción",
    outcomeLabel: labels.get(outcomeId) ?? null,
  };
}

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

        const assignedUserId = pickCreationAssignee(
          { kind: scope.kind, userId: ctx.userId },
          input.assignedUserId,
        );
        const assignee = await assertAssignable(ctx, assignedUserId, branchId, {
          sellersOnly: true,
        });

        const blockedAssignee = await blockedAssigneeAudit(ctx, assignee);
        assertPurchaseDateInRange(input.expectedPurchaseDate, null, tenantTimeZone(ctx));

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

        const firstInteraction = needsFirstInteraction(stage.category)
          ? await assertFirstInteraction(ctx, input)
          : null;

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
          const homonyms = await assertNoDuplicateProspect(tx, ctx, {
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
            // Who confirmed a homonym is the actor of this entry; the match stays named (44).
            ...(blockedAssignee || homonyms.length > 0
              ? {
                  changes: {
                    ...blockedAssignee?.changes,
                    ...(homonyms.length > 0
                      ? { homonymOf: { from: null, to: homonymLabel(ctx, homonyms) } }
                      : {}),
                  },
                }
              : {}),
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

          if (firstInteraction) {
            const [logged] = await tx
              .insert(interactions)
              .values({
                tenantId: ctx.tenantId,
                prospectId: row.id,
                userId: ctx.userId,
                typeId: firstInteraction.typeId,
                outcomeId: firstInteraction.outcomeId,
                occurredAt: now,
              })
              .returning({ id: interactions.id });
            if (!logged) throw new Error("insert returned no row");
            await recordActivity(tx, {
              tenantId: ctx.tenantId,
              actorUserId: ctx.userId,
              action: "interaction.created",
              entityType: "interaction",
              entityId: logged.id,
              entityLabel: `${firstInteraction.typeLabel} · ${label}`,
              branchId,
              metadata: {
                prospectId: row.id,
                typeLabel: firstInteraction.typeLabel,
                outcomeLabel: firstInteraction.outcomeLabel,
                occurredAt: now.toISOString(),
              },
            });
          }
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
