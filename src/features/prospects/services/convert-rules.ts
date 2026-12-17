import type { PipelineStageCategory } from "@/db/schema/catalogs";
import type { PaymentInstrument } from "@/db/schema/prospects";

/** Category that means "sale closed". Pure module: the Kanban, the detail and the server share it. */
export const CONVERTED_CATEGORY: PipelineStageCategory = "converted";

export const REOPEN_FORBIDDEN_MESSAGE =
  "Solo un gerente o un administrador puede sacar una venta de Convertido";

export function isConversion(from: PipelineStageCategory, to: PipelineStageCategory): boolean {
  return to === CONVERTED_CATEGORY && from !== CONVERTED_CATEGORY;
}

/** Leaving Convertido undoes a sale: only roles with `prospects:reopen_converted`. */
export function isReopening(from: PipelineStageCategory, to: PipelineStageCategory): boolean {
  return from === CONVERTED_CATEGORY && to !== CONVERTED_CATEGORY;
}

/**
 * Why the lead cannot be a sale yet: Convertido needs the down payment and the forma de pago
 * (tarjeta / efectivo; financed is always tarjeta). `null` = it can convert.
 */
export function conversionBlocker(p: {
  hasDownPayment: boolean;
  paymentInstrument: PaymentInstrument | null;
}): string | null {
  const missing = [
    p.hasDownPayment ? null : "el enganche",
    p.paymentInstrument ? null : "la forma de pago",
  ].filter((m) => m !== null);
  return missing.length > 0 ? `Para convertir el prospecto registra ${missing.join(" y ")}` : null;
}

export const CONVERT_NEEDS_SELLER =
  "Asigna un vendedor antes de convertir: la venta se le acredita";

/**
 * Why a lead cannot move to Convertido right now: its sale data, then the seller the sale is
 * credited to (an old "Sin asignar" lead must get one first). `null` = it can convert.
 */
export function stageConversionBlocker(p: {
  hasDownPayment: boolean;
  paymentInstrument: PaymentInstrument | null;
  assignedUserId: string | null;
}): string | null {
  return conversionBlocker(p) ?? (p.assignedUserId ? null : CONVERT_NEEDS_SELLER);
}
