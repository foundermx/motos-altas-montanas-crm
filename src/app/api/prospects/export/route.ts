import { exportProspectsCsv } from "@/features/prospects/queries/export-prospects-csv";
import { parseProspectFilters } from "@/features/prospects/schemas/prospect-filters-schema";
import { csvDownload, tenantContextOrResponse } from "@/lib/http/csv-response";
import { can } from "@/lib/permissions/can";

/** CSV download of the prospect list with the same filters (and scope) as `/prospects`. */
export async function GET(request: Request) {
  const result = await tenantContextOrResponse();
  if ("response" in result) return result.response;
  const { ctx } = result;
  if (!can(ctx, "prospects:export")) return new Response(null, { status: 403 });

  const { searchParams } = new URL(request.url);
  const filters = parseProspectFilters(Object.fromEntries(searchParams));
  const csv = await exportProspectsCsv(ctx, filters);
  const suffix = [filters.from, filters.to].filter(Boolean).join("_") || "todo";
  return csvDownload(csv, `prospectos_${suffix}.csv`);
}
