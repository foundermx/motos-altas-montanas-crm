import { exportFollowUpsCsv } from "@/features/follow-ups/queries/export-follow-ups-csv";
import { resolveAgendaFilters } from "@/features/follow-ups/services/resolve-agenda-filters";
import { csvDownload, tenantContextOrResponse } from "@/lib/http/csv-response";
import { can } from "@/lib/permissions/can";

/** CSV download of the follow-up agenda with the same filters (and scope) as `/follow-ups`. */
export async function GET(request: Request) {
  const result = await tenantContextOrResponse();
  if ("response" in result) return result.response;
  const { ctx } = result;
  if (!can(ctx, "follow_ups:export")) return new Response(null, { status: 403 });

  const { searchParams } = new URL(request.url);
  const filters = resolveAgendaFilters(Object.fromEntries(searchParams), ctx, new Date());
  const csv = await exportFollowUpsCsv(ctx, filters);
  return csvDownload(csv, "seguimientos.csv");
}
