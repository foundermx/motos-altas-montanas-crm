"use client";

import { LayoutGrid, Package, Plus, Rows3 } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { useRouter } from "@/components/layout/navigation-progress";
import { DataTableShell } from "@/components/shared/data-table-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { PaginationControls } from "@/components/shared/pagination-controls";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useDraftOpen } from "@/hooks/use-draft";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/utils/format";

import type { ProductListItem, ProductListResult } from "../queries/list-products";
import { InterestedLink } from "./interested-link";
import { ProductActions } from "./product-actions";
import { ProductFilters } from "./product-filters";
import { ProductFormSheet } from "./product-form-sheet";
import { ProductPicture } from "./product-picture";

export type ProductView = "table" | "cards";

type Props = {
  result: ProductListResult;
  includeInactive: boolean;
  hasSearch: boolean;
  currency: string;
  view: ProductView;
  /** Brands already in the catalog, for the form. */
  brands: string[];
  /** UI capability derived server-side from `products:manage` (server still enforces). */
  canManage: boolean;
  canExport: boolean;
};

const subtitle = (p: ProductListItem) => [p.brand, p.model, p.year].filter(Boolean).join(" · ");

export function ProductStatus({ isActive }: { isActive: boolean }) {
  return (
    <StatusBadge
      label={isActive ? "Activa" : "Inactiva"}
      color={isActive ? "var(--success)" : "var(--stage-not_interested)"}
      size="sm"
    />
  );
}

/** Catalog: cards to sell from, and a table for whoever manages it (always cards on phones). */
export function ProductTable({
  result,
  includeInactive,
  hasSearch,
  currency,
  view,
  brands,
  canManage,
  canExport,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [creating, setCreating] = useDraftOpen("product:new");
  const { items, total, page, pageSize } = result;
  const table = canManage && view === "table";

  function changeView(next: string) {
    if (!next) return;
    const sp = new URLSearchParams(searchParams.toString());
    sp.set("view", next);
    router.replace(`${pathname}?${sp.toString()}`);
  }

  const actions = (p: ProductListItem, className?: string) =>
    canManage ? (
      <ProductActions product={p} currency={currency} brands={brands} className={className} />
    ) : null;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ProductFilters includeInactive={includeInactive} canExport={canExport} />
        {canManage ? (
          <div className="flex items-center gap-3 max-sm:w-full">
            <ToggleGroup
              type="single"
              variant="pill"
              spacing={1}
              value={view}
              onValueChange={changeView}
              aria-label="Vista"
              className="max-md:hidden [&_[data-slot=toggle-group-item]]:h-10 [&_[data-slot=toggle-group-item]]:px-4"
            >
              <ToggleGroupItem value="table" aria-label="Tabla">
                <Rows3 />
                Tabla
              </ToggleGroupItem>
              <ToggleGroupItem value="cards" aria-label="Tarjetas">
                <LayoutGrid />
                Tarjetas
              </ToggleGroupItem>
            </ToggleGroup>
            <Button onClick={() => setCreating(true)} className="shrink-0 max-sm:w-full">
              <Plus />
              Nuevo producto
            </Button>
          </div>
        ) : null}
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={Package}
          title={hasSearch ? "Sin resultados" : "Sin productos"}
          description={
            hasSearch
              ? "Ningún producto coincide con la búsqueda."
              : includeInactive
                ? "Aún no hay productos registrados."
                : "No hay productos activos. Activa 'Mostrar inactivos' o crea uno nuevo."
          }
        />
      ) : (
        <>
          {table ? (
            <DataTableShell className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nombre</TableHead>
                    <TableHead>Marca / modelo</TableHead>
                    <TableHead>Año</TableHead>
                    <TableHead className="text-right">Precio</TableHead>
                    <TableHead>Interesados</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="w-12" aria-label="Acciones" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <ProductPicture product={p} className="size-11 shrink-0 rounded-lg" />
                          <Link href={`/products/${p.id}`} className="font-medium hover:underline">
                            {p.name}
                          </Link>
                        </div>
                      </TableCell>
                      <TableCell>{[p.brand, p.model].filter(Boolean).join(" ") || "—"}</TableCell>
                      <TableCell className="tabular-nums">{p.year ?? "—"}</TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatCurrency(p.price, currency)}
                      </TableCell>
                      <TableCell>
                        <InterestedLink productId={p.id} count={p.interestedCount} />
                      </TableCell>
                      <TableCell>
                        <ProductStatus isActive={p.isActive} />
                      </TableCell>
                      <TableCell>{actions(p)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </DataTableShell>
          ) : null}
          <ul className={cn("grid gap-4 sm:grid-cols-2 xl:grid-cols-3", table && "md:hidden")}>
            {items.map((p) => (
              <li key={p.id} className={p.isActive ? undefined : "opacity-70"}>
                <Card
                  size="sm"
                  className="hover:ring-primary/30 has-[a:focus-visible]:ring-ring relative h-full transition-shadow"
                >
                  <CardContent className="flex h-full flex-col gap-4">
                    <ProductPicture product={p} className="h-32" />
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1">
                        {/* The whole card opens the detail; the other controls sit above this. */}
                        <Link
                          href={`/products/${p.id}`}
                          className="block truncate text-lg font-medium outline-none after:absolute after:inset-0"
                          title={p.name}
                        >
                          {p.name}
                        </Link>
                        <p className="text-muted-foreground truncate text-sm">
                          {subtitle(p) || "—"}
                        </p>
                      </div>
                      {actions(p, "relative z-10 -mt-1 -mr-1")}
                    </div>
                    <p className="mt-auto text-3xl font-bold tracking-tight tabular-nums">
                      {formatCurrency(p.price, currency)}
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <InterestedLink
                        productId={p.id}
                        count={p.interestedCount}
                        className="relative z-10"
                      />
                      {p.isActive ? null : <ProductStatus isActive={false} />}
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
          <PaginationControls page={page} pageSize={pageSize} total={total} />
        </>
      )}

      {canManage ? (
        <ProductFormSheet
          open={creating}
          onOpenChange={setCreating}
          currency={currency}
          brands={brands}
          draftKey="product:new"
        />
      ) : null}
    </>
  );
}
