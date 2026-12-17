import type { CreditStatus, LeadTemperature, PaymentMethod } from "@/db/schema/prospects";

/**
 * Lead temperature rules (pure; shared by the form and the server):
 *  - Frío: basic data only.
 *  - Tibio: `WARM_REQUIREMENTS` (financed ⇒ financing company + credit status as well).
 *  - Caliente: Tibio + credit approved or down payment made — ready to close.
 * The seller sets the temperature; the system suggests the highest one the data meets, rejects
 * one whose data is missing and only warns when the seller keeps a lower one (ADR 009).
 * Exception: an approved credit moves the lead to Caliente automatically (`forcedTemperature`).
 * The validation, the help text and the suggestion all read `WARM_REQUIREMENTS`.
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

const financed = (p: TemperatureProfile) => p.paymentMethod === "financed";

/** What a Tibio lead needs (`when`: only in that case). Caliente needs it too. */
const WARM_REQUIREMENTS: readonly {
  field: keyof TemperatureProfile;
  label: string;
  /** Grammatical gender of the label: "es requerida" vs "es requerido". */
  feminine?: true;
  when?: (p: TemperatureProfile) => boolean;
}[] = [
  { field: "email", label: "Correo" },
  { field: "productId", label: "Moto de interés", feminine: true },
  { field: "expectedPurchaseDate", label: "Fecha estimada de compra", feminine: true },
  { field: "paymentMethod", label: "Método de pago" },
  { field: "financingCompanyId", label: "Financiera", feminine: true, when: financed },
  { field: "creditStatus", label: "Estatus del crédito", when: financed },
];
const HOT_REQUIREMENT = "crédito aprobado o enganche";

export function temperatureIssues(
  temperature: LeadTemperature,
  p: TemperatureProfile,
): TemperatureIssue[] {
  if (temperature === "cold") return [];
  // Messages never name the level: tenants may rename them (`resolveTemperatureLabels`).
  const issues: TemperatureIssue[] = WARM_REQUIREMENTS.filter(
    (r) => (r.when?.(p) ?? true) && !p[r.field],
  ).map((r) => ({
    field: r.field,
    message: `${r.label} es ${r.feminine ? "requerida" : "requerido"} para esta temperatura`,
  }));
  // A credit status left over from switching to cash does not count: it is cleared on save.
  if (temperature === "hot" && !forcedTemperature(p) && !p.hasDownPayment) {
    issues.push({
      field: financed(p) ? "creditStatus" : "hasDownPayment",
      message: `La temperatura más alta requiere ${HOT_REQUIREMENT} apartado`,
    });
  }
  return issues;
}

/** "a, b y c". */
function joinEs(items: string[]): string {
  return items.length <= 1
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} y ${items.at(-1)}`;
}

/** What each level asks for, written from the same requirements (tenant's level names). */
export function temperatureRequirements(
  labels: Record<LeadTemperature, { label: string }>,
): Record<LeadTemperature, string> {
  const lower = (when: boolean) =>
    WARM_REQUIREMENTS.filter((r) => Boolean(r.when) === when).map((r) => r.label.toLowerCase());
  return {
    cold: "solo datos básicos",
    warm: `${joinEs(lower(false))}; si es financiado, también ${joinEs(lower(true))}`,
    hot: `lo de ${labels.warm.label} más ${HOT_REQUIREMENT}`,
  };
}

/** Help under the temperature picker in the prospect form. */
export function temperatureHelp(labels: Record<LeadTemperature, { label: string }>): string {
  const req = temperatureRequirements(labels);
  return (
    `${labels.cold.label}: ${req.cold}. ${labels.warm.label}: ${req.warm}. ` +
    `${labels.hot.label}: ${req.hot}. ` +
    "Se sugiere la temperatura que cumplen los datos; puedes guardar una menor."
  );
}

/** Fields the temperature makes required (the form marks them with *). */
export function temperatureRequiredFields(
  temperature: LeadTemperature,
  p: TemperatureProfile,
): Set<keyof TemperatureProfile> {
  if (temperature === "cold") return new Set();
  return new Set(WARM_REQUIREMENTS.filter((r) => r.when?.(p) ?? true).map((r) => r.field));
}

const RANK: Record<LeadTemperature, number> = { cold: 0, warm: 1, hot: 2 };

/** The seller kept a lower temperature than the data meets: allowed, the form only warns. */
export function isBelowSuggestion(selected: LeadTemperature, suggested: LeadTemperature): boolean {
  return RANK[selected] < RANK[suggested];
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
