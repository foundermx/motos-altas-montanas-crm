import { exportActivityCsv } from "@/features/audit-log/queries/export-activity-csv";
import { parseActivityFilters } from "@/features/audit-log/schemas/activity-filters-schema";
import { AppError } from "@/lib/errors/app-error";
import { can } from "@/lib/permissions/can";
import { requireTenantContext } from "@/lib/tenant/get-tenant-context";

/** CSV download of the activity log with the same filters (and scope) as `/activity`. */
export async function GET(request: Request) {
  let ctx;
  try {
    ctx = await requireTenantContext();
  } catch (error) {
    const code = error instanceof AppError ? error.code : "INTERNAL";
    return new Response(null, { status: code === "UNAUTHENTICATED" ? 401 : 403 });
  }
  if (!can(ctx, "activity_log:export")) return new Response(null, { status: 403 });

  const { searchParams } = new URL(request.url);
  const filters = parseActivityFilters(Object.fromEntries(searchParams));
  const csv = await exportActivityCsv(ctx, filters);
  const suffix = [filters.from, filters.to].filter(Boolean).join("_") || "todo";

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="actividad_${suffix}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
