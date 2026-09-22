import { exportUsersCsv } from "@/features/users/queries/export-users-csv";
import { userFiltersSchema } from "@/features/users/schemas/user-schema";
import { csvDownload, tenantContextOrResponse } from "@/lib/http/csv-response";
import { can } from "@/lib/permissions/can";

/** CSV download of the user list with the same filters (and scope) as `/users`. */
export async function GET(request: Request) {
  const result = await tenantContextOrResponse();
  if ("response" in result) return result.response;
  const { ctx } = result;
  if (!can(ctx, "users:export")) return new Response(null, { status: 403 });

  const { searchParams } = new URL(request.url);
  const parsed = userFiltersSchema.safeParse(Object.fromEntries(searchParams));
  const filters = parsed.success ? parsed.data : userFiltersSchema.parse({});
  const csv = await exportUsersCsv(ctx, filters);
  return csvDownload(csv, "usuarios.csv");
}
