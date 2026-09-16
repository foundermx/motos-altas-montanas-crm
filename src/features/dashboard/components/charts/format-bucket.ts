import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";

import type { Bucket } from "../../lib/buckets";

/** Axis label for a `yyyy-MM-dd` bucket key: "15 sep" for days, "sem. 14 sep" for weeks. */
export function formatBucketLabel(key: string, bucket: Bucket): string {
  const d = parseISO(key);
  return bucket === "day"
    ? format(d, "d MMM", { locale: es })
    : `sem. ${format(d, "d MMM", { locale: es })}`;
}

/** Tooltip label: full date for days, "Semana del 14 sep 2026" for weeks. */
export function formatBucketTooltip(key: string, bucket: Bucket): string {
  const d = parseISO(key);
  return bucket === "day"
    ? format(d, "EEEE d 'de' MMMM", { locale: es })
    : `Semana del ${format(d, "d MMM yyyy", { locale: es })}`;
}
