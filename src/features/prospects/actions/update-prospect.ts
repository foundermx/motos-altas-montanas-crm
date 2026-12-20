"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { prospects } from "@/db/schema/prospects";
import { assertCatalogItem } from "@/features/catalogs/queries/get-catalog-options";
import { assertProductsOfTenant } from "@/features/products/queries/get-product-options";
import { diffChanges, recordActivity } from "@/lib/audit";
import { runAction } from "@/lib/actions/run-action";
import { AppError } from "@/lib/errors/app-error";
import { fullName } from "@/lib/utils/format";
import { normalizePhone } from "@/lib/utils/phone";
import { tenantTimeZone } from "@/lib/utils/time-zone";

import { getProspectOrThrow } from "../queries/get-prospect-or-throw";
import { updateProspectSchema } from "../schemas/prospect-schema";
import { assertNoDuplicateProspect } from "../services/assert-no-duplicates";
import { conversionBlocker } from "../services/convert-rules";
import { commercialColumns } from "../services/prospect-fields";
import { assertPurchaseDateInRange } from "../services/purchase-date";
import { creditRuleTemperatureReason } from "../services/temperature";
import {
  getProductLines,
  productLinesSignature,
  replaceProductLines,
} from "../services/save-product-lines";

const AUDITED_FIELDS = [
  "firstName",
  "lastName",
  "phone",
  "email",
  "contactMethodId",
  "sourceId",
  "products",
  "temperature",
  "expectedPurchaseDate",
  "paymentMethod",
  "paymentInstrument",
  "financingCompanyId",
  "creditStatus",
  "hasDownPayment",
  "notes",
] as const;

/**
 * Edits contact/commercial fields, including the motos of interest (same prospect, same
 * history: only the motos change) and the temperature, which the seller keeps up to date.
 * Branch, assignee and stage have their own audited actions.
 */
export async function updateProspect(input: unknown) {
  return runAction(
    {
      schema: updateProspectSchema,
      permission: "prospects:update",
      handler: async ({ input, ctx }) => {
        const { id } = input;
        // Scope enforced here: a seller can only reach their own prospects.
        const before = await getProspectOrThrow(ctx, id);
        assertPurchaseDateInRange(
          input.expectedPurchaseDate,
          before.expectedPurchaseDate,
          tenantTimeZone(ctx),
        );

        if (input.contactMethodId)
          await assertCatalogItem(ctx, "contact_method", input.contactMethodId);
        await assertCatalogItem(ctx, "lead_source", input.sourceId);
        const beforeLines = await getProductLines(ctx.tenantId, id);
        const productLabels = await assertProductsOfTenant(
          ctx,
          input.products.map((l) => l.productId),
          // Lines already on the lead (or the legacy principal) may point at a now-inactive moto.
          {
            allowInactiveIds: [
              ...beforeLines.map((l) => l.productId),
              ...(before.productId ? [before.productId] : []),
            ],
          },
        );
        const commercial = commercialColumns(input);
        // `convertedAt` is set exactly while the lead sits in a converted stage (ADR 005). No field
        // errors: the forma de pago field is hidden once the payment method is cleared.
        if (before.convertedAt && conversionBlocker(commercial)) {
          throw AppError.businessRule("Una venta debe conservar el enganche y la forma de pago");
        }
        if (commercial.financingCompanyId) {
          await assertCatalogItem(ctx, "financing_company", commercial.financingCompanyId);
        }

        const fields = {
          firstName: input.firstName,
          lastName: input.lastName ?? null,
          phone: input.phone,
          phoneNormalized: normalizePhone(input.phone),
          email: input.email ?? null,
          contactMethodId: input.contactMethodId ?? null,
          sourceId: input.sourceId,
          ...commercial,
          notes: input.notes ?? null,
        };
        const label = fullName(fields.firstName, fields.lastName);
        const nameChanged =
          fullName(before.firstName, before.lastName).toLowerCase() !== label.toLowerCase();

        await db.transaction(async (tx) => {
          await assertNoDuplicateProspect(
            tx,
            ctx,
            {
              phone: fields.phone,
              phoneNormalized: fields.phoneNormalized,
              firstName: fields.firstName,
              lastName: fields.lastName,
              // Only a renamed prospect can newly collide by name.
              confirmDuplicateName: input.confirmDuplicateName || !nameChanged,
              phoneUnchanged: fields.phoneNormalized === before.phoneNormalized,
            },
            id,
          );

          await tx
            .update(prospects)
            .set(fields)
            .where(and(eq(prospects.id, id), eq(prospects.tenantId, ctx.tenantId)));
          await replaceProductLines(tx, ctx.tenantId, id, input.products);

          const changes = diffChanges(
            { ...before, products: productLinesSignature(beforeLines, productLabels) } as Record<
              string,
              unknown
            >,
            { ...fields, products: productLinesSignature(input.products, productLabels) },
            AUDITED_FIELDS,
          );
          // A temperature moved by the credit rule gets its own entry, marked automatic with the
          // reason, so it never reads as the seller's pick (and never goes unrecorded).
          const autoReason = creditRuleTemperatureReason(before, fields);
          const { temperature: temperatureChange, ...otherChanges } = changes;
          if (!autoReason || Object.keys(otherChanges).length > 0) {
            await recordActivity(tx, {
              tenantId: ctx.tenantId,
              actorUserId: ctx.userId,
              action: "prospect.updated",
              entityType: "prospect",
              entityId: id,
              entityLabel: label,
              branchId: before.branchId,
              changes: autoReason ? otherChanges : changes,
            });
          }
          if (autoReason && temperatureChange) {
            await recordActivity(tx, {
              tenantId: ctx.tenantId,
              actorUserId: ctx.userId,
              action: "prospect.temperature_changed",
              entityType: "prospect",
              entityId: id,
              entityLabel: label,
              branchId: before.branchId,
              changes: { temperature: temperatureChange },
              metadata: { automatic: true, reason: autoReason },
            });
          }
        });

        revalidatePath("/prospects");
        revalidatePath(`/prospects/${id}`);
        revalidatePath("/pipeline");
        return { id };
      },
    },
    input,
  );
}
