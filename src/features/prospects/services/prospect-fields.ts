import type { z } from "zod";

import type { prospectFieldsSchema } from "../schemas/prospect-schema";

type ProspectFields = z.output<typeof prospectFieldsSchema>;

/**
 * Column values for the commercial profile. Financing data only makes sense for financed
 * purchases, so it is cleared for cash; a financed purchase is always paid by card.
 */
export function commercialColumns(input: ProspectFields) {
  const financed = input.paymentMethod === "financed";
  return {
    productId: input.products[0]!.productId,
    temperature: input.temperature,
    expectedPurchaseDate: input.expectedPurchaseDate ?? null,
    paymentMethod: input.paymentMethod ?? null,
    paymentInstrument: financed
      ? ("card" as const)
      : input.paymentMethod === "cash"
        ? (input.paymentInstrument ?? null)
        : null,
    financingCompanyId: financed ? (input.financingCompanyId ?? null) : null,
    creditStatus: financed ? (input.creditStatus ?? null) : null,
    hasDownPayment: input.hasDownPayment,
  };
}
