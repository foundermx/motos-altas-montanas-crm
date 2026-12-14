import type {
  CreditStatus,
  LeadTemperature,
  PaymentInstrument,
  PaymentMethod,
} from "@/db/schema/prospects";

/**
 * Lead temperature rules (pure; shared by the form and the server):
 *  - Frío: basic data (name, phone, email, source, motorcycle — the form requires them for every lead).
 *  - Tibio: purchase date and product defined, email captured, payment method chosen
 *    (financed ⇒ financing company + credit status).
 *  - Caliente: Tibio + credit approved or down payment made — ready to close.
 * The seller sets the temperature; the system suggests it and rejects one whose data is missing.
 * Exception: an approved credit moves the lead to Caliente automatically (`forcedTemperature`).
 */
export type TemperatureProfile = {
  email?: string | null;
  productId?: string | null;
  expectedPurchaseDate?: string | null;
  paymentMethod?: PaymentMethod | null;
  financingCompanyId?: string | null;
  creditStatus?: CreditStatus | null;
  hasDownPayment?: boolean | null;
};

export type TemperatureIssue = { field: keyof TemperatureProfile; message: string };

export function temperatureIssues(
  temperature: LeadTemperature,
  p: TemperatureProfile,
): TemperatureIssue[] {
  if (temperature === "cold") return [];
  // Messages never name the level: tenants may rename them (`resolveTemperatureLabels`).
  const issues: TemperatureIssue[] = [];
  const require = (ok: unknown, field: keyof TemperatureProfile, what: string) => {
    if (!ok) issues.push({ field, message: `${what} es requerido para esta temperatura` });
  };
  require(p.email, "email", "Correo");
  require(p.productId, "productId", "Moto de interés");
  require(p.expectedPurchaseDate, "expectedPurchaseDate", "Fecha estimada de compra");
  require(p.paymentMethod, "paymentMethod", "Método de pago");
  if (p.paymentMethod === "financed") {
    require(p.financingCompanyId, "financingCompanyId", "Financiera");
    require(p.creditStatus, "creditStatus", "Estatus del crédito");
  }
  // A credit status left over from switching to cash does not count: it is cleared on save.
  if (temperature === "hot" && !forcedTemperature(p) && !p.hasDownPayment) {
    issues.push({
      field: p.paymentMethod === "financed" ? "creditStatus" : "hasDownPayment",
      message: "La temperatura más alta requiere crédito aprobado o enganche apartado",
    });
  }
  return issues;
}

/** Highest temperature the captured data supports. */
export function suggestTemperature(p: TemperatureProfile): LeadTemperature {
  if (temperatureIssues("hot", p).length === 0) return "hot";
  if (temperatureIssues("warm", p).length === 0) return "warm";
  return "cold";
}

/**
 * Temperature imposed by the data, whatever the seller picked: once the bank approves the credit
 * the lead is Caliente (client rule). `null` = the seller decides.
 */
export function forcedTemperature(
  p: Pick<TemperatureProfile, "paymentMethod" | "creditStatus">,
): LeadTemperature | null {
  return p.paymentMethod === "financed" && p.creditStatus === "approved" ? "hot" : null;
}

/**
 * Temperature after the credit data changes: an approved credit raises the lead to Caliente and
 * losing it drops a Caliente the data no longer supports. `null` = keep the current one.
 */
export function temperatureAfterCreditChange(
  current: LeadTemperature,
  p: TemperatureProfile,
): LeadTemperature | null {
  const next =
    forcedTemperature(p) ??
    (current === "hot" && temperatureIssues("hot", p).length > 0 ? suggestTemperature(p) : null);
  return next === current ? null : next;
}

const CONVERSION_LABELS: Record<keyof TemperatureProfile | "paymentInstrument", string> = {
  email: "correo",
  productId: "moto de interés",
  expectedPurchaseDate: "fecha estimada de compra",
  paymentMethod: "método de pago",
  financingCompanyId: "financiera",
  creditStatus: "crédito aprobado o enganche",
  hasDownPayment: "enganche / apartado",
  paymentInstrument: "forma de pago",
};

/**
 * Why a lead cannot be Convertido (a sale) yet: it needs the Caliente data plus the forma de pago,
 * whatever temperature it is in now. `null` = it can convert.
 */
export function conversionError(
  p: TemperatureProfile & { paymentInstrument?: PaymentInstrument | null },
): string | null {
  const fields: (keyof typeof CONVERSION_LABELS)[] = temperatureIssues("hot", p).map(
    (i) => i.field,
  );
  if (p.paymentMethod === "cash" && !p.paymentInstrument) fields.push("paymentInstrument");
  if (fields.length === 0) return null;
  const missing = [...new Set(fields.map((f) => CONVERSION_LABELS[f]))];
  return `Para convertir el prospecto falta: ${missing.join(", ")}`;
}
