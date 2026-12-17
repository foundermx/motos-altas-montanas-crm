/**
 * Conversion rate shown on the dashboard: of the prospects created in the period (actor's scope),
 * the share that is already a sale, as a percentage with one decimal. Never above 100%; `null`
 * when nothing was created in the period (no division by zero, rendered as "—").
 */
export function conversionRate(converted: number, createdInPeriod: number): number | null {
  if (createdInPeriod <= 0) return null;
  return Math.round((converted / createdInPeriod) * 1000) / 10;
}

/** The counts behind the rate, so the dashboard can be checked by hand. */
export function conversionCaption(converted: number, createdInPeriod: number): string {
  if (createdInPeriod <= 0) return "Sin prospectos creados en el periodo";
  const noun = createdInPeriod === 1 ? "prospecto" : "prospectos";
  return `${converted} de ${createdInPeriod} ${noun} del periodo ya ${converted === 1 ? "es" : "son"} venta`;
}

/** Shown in the gauge's tooltip: one formula for every role; only the data scope changes. */
export const CONVERSION_FORMULA =
  "Prospectos creados en el periodo que ya son venta ÷ prospectos creados en el periodo × 100. Misma fórmula para todos; cada rol ve sus datos: el vendedor los suyos, el gerente su sucursal y el supervisor toda la organización (o el vendedor/sucursal del filtro).";
