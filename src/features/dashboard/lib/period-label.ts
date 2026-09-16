import { format, isSameDay, isSameYear } from "date-fns";
import { es } from "date-fns/locale";

import type { DateRange } from "@/lib/utils/date-range";
import type { PeriodPreset } from "@/lib/validation/common";

/** Human label for the active period: "Este mes", "Esta semana", "Hoy" or "1 sep – 15 sep 2026". */
export function periodLabel(period: PeriodPreset, range: DateRange): string {
  switch (period) {
    case "today":
      return "Hoy";
    case "week":
      return "Esta semana";
    case "month":
      return "Este mes";
    case "custom": {
      if (isSameDay(range.from, range.to)) return format(range.from, "d MMM yyyy", { locale: es });
      const fromFmt = isSameYear(range.from, range.to) ? "d MMM" : "d MMM yyyy";
      return `${format(range.from, fromFmt, { locale: es })} – ${format(range.to, "d MMM yyyy", { locale: es })}`;
    }
  }
}
