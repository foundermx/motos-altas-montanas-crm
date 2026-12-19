import type { Metadata } from "next";
import { forbidden } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { PageHeader } from "@/components/shared/page-header";
import { ProductTable } from "@/features/products/components/product-table";
import { listProductBrands, listProducts } from "@/features/products/queries/list-products";
import { productFiltersSchema } from "@/features/products/schemas/product-schema";
import { can } from "@/lib/permissions/can";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";
import { getParam } from "@/lib/utils/search-params";

export const metadata: Metadata = { title: "Productos" };

export default async function ProductsPage(props: PageProps<"/products">) {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "products:view")) forbidden();

  const sp = await props.searchParams;
  const parsed = productFiltersSchema.safeParse({
    q: getParam(sp, "q"),
    page: getParam(sp, "page"),
    includeInactive: getParam(sp, "inactive"),
  });
  const filters = parsed.success ? parsed.data : productFiltersSchema.parse({});

  const canManage = can(ctx, "products:manage");
  const [result, brands] = await Promise.all([
    listProducts(ctx, filters),
    canManage ? listProductBrands(ctx) : Promise.resolve([]),
  ]);
  const currency = ctx.tenant.settings.currency ?? "MXN";

  return (
    <>
      <AppHeader title="Productos" />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <PageHeader description="Catálogo comercial disponible para asociar a prospectos." />
        <ProductTable
          result={result}
          includeInactive={filters.includeInactive}
          hasSearch={filters.q.length > 0}
          currency={currency}
          view={getParam(sp, "view") === "cards" || !canManage ? "cards" : "table"}
          brands={brands}
          canManage={canManage}
          canExport={can(ctx, "products:export")}
        />
      </div>
    </>
  );
}
