import { exportProductsCsv } from "@/features/products/queries/export-products-csv";
import { productFiltersSchema } from "@/features/products/schemas/product-schema";
import { csvDownload, tenantContextOrResponse } from "@/lib/http/csv-response";
import { can } from "@/lib/permissions/can";

/** CSV download of the product list with the same filters (and scope) as `/products`. */
export async function GET(request: Request) {
  const result = await tenantContextOrResponse();
  if ("response" in result) return result.response;
  const { ctx } = result;
  if (!can(ctx, "products:export")) return new Response(null, { status: 403 });

  const { searchParams } = new URL(request.url);
  const raw = Object.fromEntries(searchParams);
  const parsed = productFiltersSchema.safeParse({ ...raw, includeInactive: raw.inactive });
  const filters = parsed.success ? parsed.data : productFiltersSchema.parse({});
  const csv = await exportProductsCsv(ctx, filters);
  return csvDownload(csv, "productos.csv");
}
