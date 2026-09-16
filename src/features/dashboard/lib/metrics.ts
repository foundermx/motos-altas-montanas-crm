/**
 * Conversion rate shown on the dashboard: converted in period / new in period, as a percentage
 * with one decimal. `null` when there is nothing new (no division by zero, rendered as "—").
 */
export function conversionRate(converted: number, newInPeriod: number): number | null {
  if (newInPeriod <= 0) return null;
  return Math.round((converted / newInPeriod) * 1000) / 10;
}

export const CONVERSION_RATE_LABEL = "Convertidos / nuevos del periodo";
