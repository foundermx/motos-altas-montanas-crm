import { formatDateTime, formatDay, formatTime } from "@/lib/utils/format";

import type { ActivityListItem } from "./queries/list-activity";

/**
 * Serializable, presentation-ready row for client components. Dates are formatted on the
 * server (single timezone) so SSR and hydration render identical text.
 */
export type ActivityRow = Omit<ActivityListItem, "createdAt"> & {
  createdAt: string;
  createdAtLabel: string;
  /** "hoy" / "17 dic" and "19:27": the log is read day by day. */
  dayLabel: string;
  timeLabel: string;
};

export function toActivityRow(item: ActivityListItem): ActivityRow {
  return {
    ...item,
    createdAt: item.createdAt.toISOString(),
    createdAtLabel: formatDateTime(item.createdAt),
    dayLabel: formatDay(item.createdAt),
    timeLabel: formatTime(item.createdAt),
  };
}
