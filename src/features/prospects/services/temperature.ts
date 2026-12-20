import type { CreditStatus, LeadTemperature, PaymentMethod } from "@/db/schema/prospects";

import { TEMPERATURE_LABELS } from "../prospect-labels";

/**
 * Lead temperature rules (pure; shared by the form and the server):
 *  - Frío: basic data only.
 *  - Tibio: `WARM_REQUIREMENTS` (financed ⇒ financing company + credit status as well).
 *  - Tibio, financed: only once the financiera approves the credit (client, 2026-12-17: "Tibio es el
 *    que ya está autorizado por la financiera pero aún no tiene el enganche"). Not approved ⇒ Frío.
 *  - Caliente: Tibio + down payment made ("ya tiene el dinero"), cash or financed. A purchase date
 *    alone never makes it Caliente (decision 2026-12-17).
 * The seller sets the temperature; the system suggests the highest one the data meets, rejects
 * one whose data is missing and only warns when the seller keeps a lower one (ADR 009).
 * Exception: an approved credit makes the lead at least Tibio (`effectiveTemperature`). Client,
 * 2026-12-17: Tibio = approved by the financiera but no down payment or date yet.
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
];
/** Financed Tibio: the financiera already approved the credit. */
const WARM_CREDIT = "crédito aprobado por la financiera";
/** Caliente: the money is in, cash or financed. */
const HOT_DOWN_PAYMENT = "enganche o apartado";

type Labels = Record<LeadTemperature, { label: string }>;
const DEFAULT_LABELS = Object.fromEntries(
  Object.entries(TEMPERATURE_LABELS).map(([t, label]) => [t, { label }]),
) as Labels;

/**
 * What the data lacks for `temperature`. Messages name the level with the tenant's labels when
 * given (`resolveTemperatureLabels`; the form passes them), the default names otherwise.
 */
export function temperatureIssues(
  temperature: LeadTemperature,
  p: TemperatureProfile,
  labels: Labels = DEFAULT_LABELS,
): TemperatureIssue[] {
  if (temperature === "cold") return [];
  const issues: TemperatureIssue[] = WARM_REQUIREMENTS.filter(
    (r) => (r.when?.(p) ?? true) && !p[r.field],
  ).map((r) => ({
    field: r.field,
    message: `${r.label} es ${r.feminine ? "requerida" : "requerido"} para esta temperatura`,
  }));
  const level = labels[temperature].label;
  // A status left over from switching to cash is cleared on save.
  if (financed(p) && !creditApproved(p)) {
    issues.push({ field: "creditStatus", message: `${level} requiere ${WARM_CREDIT}` });
  }
  if (temperature === "hot" && !p.hasDownPayment) {
    issues.push({ field: "hasDownPayment", message: `${level} requiere ${HOT_DOWN_PAYMENT}` });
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
    warm: `${joinEs(lower(false))}; si es financiado, también ${joinEs([...lower(true), WARM_CREDIT])} (ya autorizado, pero aún sin enganche)`,
    hot: `lo de ${labels.warm.label} más ${HOT_DOWN_PAYMENT} (ya tiene el dinero, listo para cerrar)`,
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
  const fields = WARM_REQUIREMENTS.filter((r) => r.when?.(p) ?? true).map((r) => r.field);
  return new Set(financed(p) ? [...fields, "creditStatus" as const] : fields);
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

export function creditApproved(p: Pick<TemperatureProfile, "paymentMethod" | "creditStatus">) {
  return p.paymentMethod === "financed" && p.creditStatus === "approved";
}

/** Temperature stored for the seller's pick: an approved credit lifts a Frío lead to Tibio. */
export function effectiveTemperature(
  picked: LeadTemperature,
  p: Pick<TemperatureProfile, "paymentMethod" | "creditStatus">,
): LeadTemperature {
  return picked === "cold" && creditApproved(p) ? "warm" : picked;
}

/**
 * Temperature after the credit data changes: an approved credit lifts a Frío lead to Tibio; losing
 * it drops a Tibio or Caliente the data no longer supports. `null` = keep the current one.
 */
export function temperatureAfterCreditChange(
  current: LeadTemperature,
  p: TemperatureProfile,
): LeadTemperature | null {
  const lifted = effectiveTemperature(current, p);
  const issues = temperatureIssues(lifted, p);
  const stale =
    lifted === "hot" ? issues.length > 0 : issues.some((i) => i.field === "creditStatus");
  const next = stale ? effectiveTemperature(suggestTemperature(p), p) : lifted;
  return next === current ? null : next;
}

/** Why the credit rule moved the temperature, as the activity log tells it. */
export const CREDIT_APPROVED_REASON = "Crédito aprobado por la financiera";
export const CREDIT_LOST_REASON = "El crédito ya no está aprobado";

/**
 * When a save changed the temperature because of the credit rule (`effectiveTemperature` /
 * `temperatureAfterCreditChange`, applied by the form or the server), the reason to record next
 * to it in the activity log, so an automatic change never looks like a manual one. `null` when the
 * temperature did not change or the change is not what the rule dictates (the seller's own pick).
 */
export function creditRuleTemperatureReason(
  before: Pick<TemperatureProfile, "paymentMethod" | "creditStatus"> & {
    temperature: LeadTemperature;
  },
  after: TemperatureProfile & { temperature: LeadTemperature },
): string | null {
  if (before.temperature === after.temperature) return null;
  if (creditApproved(after) && before.temperature === "cold" && after.temperature === "warm") {
    return CREDIT_APPROVED_REASON;
  }
  if (creditApproved(before) && !creditApproved(after)) {
    const ruled = temperatureAfterCreditChange(before.temperature, after);
    if (ruled === after.temperature) return CREDIT_LOST_REASON;
  }
  return null;
}
