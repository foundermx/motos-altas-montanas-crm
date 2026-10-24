import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";

import type { Bucket } from "../../lib/buckets";

/** Axis label for a `yyyy-MM-dd` bucket key: "15 sep" (day), "sem. 14 sep" (week), "sep 26" (month). */
export function formatBucketLabel(key: string, bucket: Bucket): string {
  const d = parseISO(key);
  if (bucket === "day") return format(d, "d MMM", { locale: es });
  if (bucket === "week") return `sem. ${format(d, "d MMM", { locale: es })}`;
  return format(d, "MMM yy", { locale: es });
}

/** Tooltip label: full date (day), "Semana del 14 sep 2026" (week), "septiembre 2026" (month). */
export function formatBucketTooltip(key: string, bucket: Bucket): string {
  const d = parseISO(key);
  if (bucket === "day") return format(d, "EEEE d 'de' MMMM", { locale: es });
  if (bucket === "week") return `Semana del ${format(d, "d MMM yyyy", { locale: es })}`;
  return format(d, "MMMM yyyy", { locale: es });
}

export const BUCKET_LABELS: Record<Bucket, string> = {
  day: "por día",
  week: "por semana",
  month: "por mes",
};
