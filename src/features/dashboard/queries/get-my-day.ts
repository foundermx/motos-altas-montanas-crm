import "server-only";

import type { FollowUpItemData } from "@/features/follow-ups/components/follow-up-item";
import { listAgenda } from "@/features/follow-ups/queries/list-agenda";
import { agendaFiltersSchema } from "@/features/follow-ups/schemas/follow-up-schema";
import { agendaItemData } from "@/features/follow-ups/services/agenda-item-data";
import { bucketFollowUps } from "@/features/follow-ups/services/bucket-follow-ups";
import { listProspects, type ProspectListItem } from "@/features/prospects/queries/list-prospects";
import { DEFAULT_PROSPECT_FILTERS } from "@/features/prospects/schemas/prospect-filters-schema";
import type { TenantContext } from "@/lib/tenant/types";
import { tenantTimeZone } from "@/lib/utils/time-zone";

export type MyDay = {
  /** Oldest first; today's after the overdue ones. */
  followUps: FollowUpItemData[];
  overdue: number;
  today: number;
  hotUntouched: number;
  untouched: { items: ProspectListItem[]; total: number };
};

const UNTOUCHED_SHOWN = 5;

/** The seller's home: what to do now, from the same queries as the agenda and the list. */
export async function getMyDay(ctx: TenantContext, now: Date = new Date()): Promise<MyDay> {
  const filters = {
    ...DEFAULT_PROSPECT_FILTERS,
    untouched: "1" as const,
    sort: "lastContactAt" as const,
    dir: "asc" as const,
  };
  const [agenda, untouched, hot] = await Promise.all([
    listAgenda(ctx, agendaFiltersSchema.parse({ assignedUserId: ctx.userId }), now),
    listProspects(ctx, { ...filters, pageSize: UNTOUCHED_SHOWN }),
    listProspects(ctx, { ...filters, temperature: "hot", pageSize: 1 }),
  ]);
  const { overdue, today } = bucketFollowUps(agenda.items, now, tenantTimeZone(ctx));
  return {
    followUps: [...overdue, ...today].map((r) => agendaItemData(ctx, r, now)),
    overdue: overdue.length,
    today: today.length,
    hotUntouched: hot.total,
    untouched: { items: untouched.items, total: untouched.total },
  };
}
