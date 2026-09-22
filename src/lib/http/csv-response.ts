import { AppError } from "@/lib/errors/app-error";
import { requireTenantContext } from "@/lib/tenant/get-tenant-context";
import type { TenantContext } from "@/lib/tenant/types";

/** Resolves the tenant context for a route handler, or a bare 401/403 Response to return. */
export async function tenantContextOrResponse(): Promise<
  { ctx: TenantContext } | { response: Response }
> {
  try {
    return { ctx: await requireTenantContext() };
  } catch (error) {
    const code = error instanceof AppError ? error.code : "INTERNAL";
    return { response: new Response(null, { status: code === "UNAUTHENTICATED" ? 401 : 403 }) };
  }
}

/** A `text/csv` download response with a filename and no caching. */
export function csvDownload(csv: string, filename: string): Response {
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
