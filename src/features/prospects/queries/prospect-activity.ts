import "server-only";

import { sql } from "drizzle-orm";

import { followUps } from "@/db/schema/follow-ups";
import { prospects } from "@/db/schema/prospects";

/**
 * Last activity of a prospect, as a SQL expression over `prospects`: its own edits, last contact
 * (interactions) and its follow-ups (any change, and pending ones count until their due date —
 * a scheduled call keeps the lead alive).
 */
export const prospectLastActivityAt = sql<Date>`greatest(
  ${prospects.createdAt},
  ${prospects.updatedAt},
  coalesce(${prospects.lastContactAt}, ${prospects.createdAt}),
  coalesce((
    select max(greatest(${followUps.updatedAt}, case when ${followUps.status} = 'pending' then ${followUps.dueAt} end))
    from ${followUps}
    where ${followUps.prospectId} = ${prospects.id} and ${followUps.tenantId} = ${prospects.tenantId}
  ), ${prospects.createdAt})
)`;
