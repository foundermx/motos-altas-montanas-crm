import "server-only";

import { sql } from "drizzle-orm";

import { followUps } from "@/db/schema/follow-ups";
import { prospects } from "@/db/schema/prospects";

/**
 * Last activity of a prospect, as a SQL expression over `prospects`: its own edits, last contact
 * (interactions) and its follow-ups (any change, and pending ones count until their due date —
 * a scheduled call keeps the lead alive).
 *
 * Nested on purpose: a single-table `select` strips the table name from the columns directly in a
 * selected `sql`, which would make the correlated subquery compare `follow_ups` with itself and
 * ignore every follow-up. Columns of a nested `sql` keep it.
 */
export const prospectLastActivityAt = sql<Date>`${sql`greatest(
  ${prospects.createdAt},
  ${prospects.updatedAt},
  coalesce(${prospects.lastContactAt}, ${prospects.createdAt}),
  coalesce((
    select max(greatest(${followUps.updatedAt}, case when ${followUps.status} = 'pending' then ${followUps.dueAt} end))
    from ${followUps}
    where ${followUps.prospectId} = ${prospects.id} and ${followUps.tenantId} = ${prospects.tenantId}
  ), ${prospects.createdAt})
)`}`;

/**
 * "Última actividad" shown on the detail: only what already happened (edits and stage changes,
 * interactions, follow-up changes such as completing one), capped at now. Never a scheduled date:
 * a follow-up due tomorrow said "en 17 horas". Retention keeps `prospectLastActivityAt`.
 */
export const prospectPastActivityAt = sql<Date>`${sql`least(now(), greatest(
  ${prospects.createdAt},
  ${prospects.updatedAt},
  ${prospects.stageChangedAt},
  coalesce(${prospects.lastContactAt}, ${prospects.createdAt}),
  coalesce((
    select max(${followUps.updatedAt})
    from ${followUps}
    where ${followUps.prospectId} = ${prospects.id} and ${followUps.tenantId} = ${prospects.tenantId}
  ), ${prospects.createdAt})
))`}`;
