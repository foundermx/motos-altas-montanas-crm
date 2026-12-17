import type { PaymentMethod } from "@/db/schema/prospects";

/**
 * Motos of a lead (pure; shared by the form and the server). By default a lead carries one moto,
 * one unit. Several models or several units (fleet) are only allowed for cash purchases: the
 * client treats a financed multi-unit lead as fraud. No upper limit on lines or quantity beyond
 * `MAX_PRODUCT_QUANTITY` (a sanity cap per line).
 */
export type ProductLine = { productId: string; quantity: number };

export const MAX_PRODUCT_QUANTITY = 999;

export type ProductLinesIssue = { message: string };

export const ONE_UNIT_UNLESS_CASH =
  "Más de una moto (o más de una unidad) solo se permite de contado. Con financiamiento es una sola moto.";

export function totalUnits(lines: readonly ProductLine[]): number {
  return lines.reduce((sum, l) => sum + l.quantity, 0);
}

/** Validation issues of the moto lines for the given payment method (empty = valid). */
export function productLinesIssues(
  lines: readonly ProductLine[],
  paymentMethod: PaymentMethod | null | undefined,
): ProductLinesIssue[] {
  if (lines.length === 0) return [{ message: "Moto de interés es requerida" }];
  const ids = lines.map((l) => l.productId);
  if (new Set(ids).size !== ids.length) {
    return [{ message: "Cada moto aparece una sola vez; ajusta su cantidad" }];
  }
  if (totalUnits(lines) > 1 && !allowsMultipleProducts(paymentMethod)) {
    return [{ message: ONE_UNIT_UNLESS_CASH }];
  }
  return [];
}

/** Whether the lead may carry more than one unit. */
export function allowsMultipleProducts(paymentMethod: PaymentMethod | null | undefined): boolean {
  return paymentMethod === "cash";
}
