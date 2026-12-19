import type {
  CreditStatus,
  LeadTemperature,
  PaymentInstrument,
  PaymentMethod,
} from "@/db/schema/prospects";
import type { TenantSettings } from "@/db/schema/tenants";

/**
 * Spanish labels for prospect enums (safe for client use). Internal keys never change.
 * Temperature labels below are the DEFAULTS; each tenant may rename the three levels
 * (`tenants.settings.temperatureLabels`) — resolve them with `resolveTemperatureLabels`. Their
 * colors are fixed tokens (blue, amber, red), so a stored custom color is ignored.
 */
export const TEMPERATURE_LABELS: Record<LeadTemperature, string> = {
  cold: "Frío",
  warm: "Tibio",
  hot: "Caliente",
};

export const TEMPERATURE_COLORS: Record<LeadTemperature, string> = {
  cold: "var(--temp-cold)",
  warm: "var(--temp-warm)",
  hot: "var(--temp-hot)",
};

export const TEMPERATURES = Object.keys(TEMPERATURE_LABELS) as LeadTemperature[];

export type TemperatureLabels = Record<LeadTemperature, { label: string; color: string }>;

/** Effective names of a tenant (defaults for anything not customized). */
export function resolveTemperatureLabels(
  custom: TenantSettings["temperatureLabels"] | undefined,
): TemperatureLabels {
  return Object.fromEntries(
    TEMPERATURES.map((t) => [
      t,
      {
        label: custom?.[t]?.label?.trim() || TEMPERATURE_LABELS[t],
        color: TEMPERATURE_COLORS[t],
      },
    ]),
  ) as TemperatureLabels;
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  financed: "Financiado",
  cash: "Contado",
};

export const PAYMENT_INSTRUMENT_LABELS: Record<PaymentInstrument, string> = {
  card: "Tarjeta",
  cash: "Efectivo",
};

export const CREDIT_STATUS_LABELS: Record<CreditStatus, string> = {
  pending: "Pendiente",
  approved: "Aprobado",
  rejected: "Rechazado",
};

/** "Lead #25". */
export function formatFolio(folio: number): string {
  return `#${folio}`;
}
