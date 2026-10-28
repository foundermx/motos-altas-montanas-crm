import "server-only";

import { sql, type AnyColumn } from "drizzle-orm";

import { prospectProducts } from "@/db/schema/prospects";

/**
 * Display label of a lead's motos for lists, pipeline and CSV: the principal moto plus
 * " +N" when it carries other models, or " ×N" when it is several units of one model (cash
 * fleets). `null` when the lead has no moto.
 */
export function productSummarySql(productName: AnyColumn, prospectId: AnyColumn) {
  return sql<
    string | null
  >`case when ${productName} is null then null else ${productName} || coalesce((
    select case
      when count(*) > 1 then ' +' || (count(*) - 1)
      when sum(pp.quantity) > 1 then ' ×' || sum(pp.quantity)
    end
    from ${prospectProducts} pp
    where pp.prospect_id = ${prospectId}
  ), '') end`;
}
