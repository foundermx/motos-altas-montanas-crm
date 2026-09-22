import "server-only";

import { assertCan } from "@/lib/permissions/can";
import type { TenantContext } from "@/lib/tenant/types";
import { CSV_EXPORT_LIMIT, toCsv } from "@/lib/utils/csv";

import type { ProductFilters } from "../schemas/product-schema";

import { listProducts } from "./list-products";

const HEADERS = ["Nombre", "Marca", "Modelo", "Año", "Precio", "Estado", "Interesados"] as const;

/**
 * CSV of the product list for the given filters (same scope as `/products`), capped at
 * `CSV_EXPORT_LIMIT`. Price is the raw numeric string so spreadsheets read it as a number.
 */
export async function exportProductsCsv(
  ctx: TenantContext,
  filters: ProductFilters,
): Promise<string> {
  assertCan(ctx, "products:export");

  const { items } = await listProducts(ctx, { ...filters, page: 1, pageSize: CSV_EXPORT_LIMIT });

  return toCsv([
    HEADERS,
    ...items.map((p) => [
      p.name,
      p.brand ?? "",
      p.model ?? "",
      p.year != null ? String(p.year) : "",
      p.price ?? "",
      p.isActive ? "Activo" : "Inactivo",
      String(p.interestedCount),
    ]),
  ]);
}
