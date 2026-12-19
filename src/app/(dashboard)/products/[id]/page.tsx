import { ChevronLeft, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden, notFound } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InterestedLink } from "@/features/products/components/interested-link";
import { ProductActions } from "@/features/products/components/product-actions";
import { ProductPicture } from "@/features/products/components/product-picture";
import { ProductStatus } from "@/features/products/components/product-table";
import { listProductBrands, listProducts } from "@/features/products/queries/list-products";
import {
  PRODUCT_TYPE_LABELS,
  productFiltersSchema,
} from "@/features/products/schemas/product-schema";
import { productQuoteText } from "@/features/products/services/quote-text";
import { can } from "@/lib/permissions/can";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";
import { formatCurrency } from "@/lib/utils/format";
import { uuidSchema } from "@/lib/validation/common";

export const metadata: Metadata = { title: "Producto" };

export default async function ProductDetailPage(props: PageProps<"/products/[id]">) {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "products:view")) forbidden();
  const { id } = await props.params;
  if (!uuidSchema.safeParse(id).success) notFound();

  const filters = productFiltersSchema.parse({ includeInactive: "1" });
  const product = (await listProducts(ctx, { ...filters, includeInactive: true }, id)).items[0];
  if (!product) notFound();

  const currency = ctx.tenant.settings.currency ?? "MXN";
  const price = formatCurrency(product.price, currency);
  const quote = productQuoteText(product, price, ctx.tenant.name);
  const canManage = can(ctx, "products:manage");
  const specs: [string, string][] = [
    ["Tipo", product.type ? PRODUCT_TYPE_LABELS[product.type] : "—"],
    ["Marca", product.brand ?? "—"],
    ["Modelo", product.model ?? "—"],
    ["Año", product.year?.toString() ?? "—"],
  ];

  return (
    <>
      <AppHeader>
        <Button asChild variant="ghost" size="sm">
          <Link href="/products">
            <ChevronLeft />
            Productos
          </Link>
        </Button>
      </AppHeader>
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <div className="grid gap-4 lg:grid-cols-2">
          <ProductPicture product={product} className="h-56 lg:h-full lg:min-h-80" />
          <div className="flex flex-col gap-4">
            <Card>
              <CardContent className="flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{product.name}</h1>
                  <ProductStatus isActive={product.isActive} />
                </div>
                <p className="text-3xl font-bold tracking-tight tabular-nums">{price}</p>
                <InterestedLink productId={product.id} count={product.interestedCount} />
                <div className="flex flex-wrap items-center gap-2">
                  {product.isActive ? (
                    <Button asChild className="max-sm:w-full">
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(quote)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Abre WhatsApp con el mensaje listo para que elijas el chat"
                      >
                        <MessageCircle />
                        Cotizar
                      </a>
                    </Button>
                  ) : null}
                  {canManage ? (
                    <ProductActions
                      as="buttons"
                      product={product}
                      currency={currency}
                      brands={await listProductBrands(ctx)}
                      className="flex gap-2 max-sm:w-full max-sm:*:flex-1"
                    />
                  ) : null}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Ficha técnica</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <dl className="divide-y">
                  {specs.map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-4 py-2.5 first:pt-0">
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd className="text-right font-medium">{value}</dd>
                    </div>
                  ))}
                </dl>
                {product.description ? (
                  <p className="whitespace-pre-wrap">{product.description}</p>
                ) : null}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}
