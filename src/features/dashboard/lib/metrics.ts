/**
 * Conversion rate shown on the dashboard: of the prospects created in the period (actor's scope),
 * the share that is already a sale, as a percentage with one decimal. Never above 100%; `null`
 * when nothing was created in the period (no division by zero, rendered as "—").
 */
export function conversionRate(converted: number, createdInPeriod: number): number | null {
  if (createdInPeriod <= 0) return null;
  return Math.round((converted / createdInPeriod) * 1000) / 10;
}

/** Tooltip of the conversion KPI: one formula for every role; only the data scope changes. */
export const CONVERSION_FORMULA =
  "Prospectos creados en el periodo que ya son venta ÷ prospectos creados en el periodo × 100. Misma fórmula para todos; cada rol ve sus datos: el vendedor los suyos, el gerente su sucursal y el supervisor toda la organización (o el vendedor/sucursal del filtro).";
