"use client";

import { Bike, MoreHorizontal, Package, Pencil, Plus, Power } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { PaginationControls } from "@/components/shared/pagination-controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatCurrency } from "@/lib/utils/format";

import { setProductActive } from "../actions/set-product-active";
import type { ProductListItem, ProductListResult } from "../queries/list-products";
import { ProductFilters } from "./product-filters";
import { ProductFormSheet, type ProductFormData } from "./product-form-sheet";

type Props = {
  result: ProductListResult;
  includeInactive: boolean;
  hasSearch: boolean;
  currency: string;
  /** UI capability derived server-side from `products:manage` (server still enforces). */
  canManage: boolean;
  canExport: boolean;
};

export function ProductTable({
  result,
  includeInactive,
  hasSearch,
  currency,
  canManage,
  canExport,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<ProductFormData | null>(null);
  const [toggling, setToggling] = useState<ProductListItem | null>(null);

  function openCreate() {
    setEditing(null);
    setSheetOpen(true);
  }
  function openEdit(p: ProductListItem) {
    setEditing({
      id: p.id,
      name: p.name,
      brand: p.brand,
      model: p.model,
      year: p.year,
      price: p.price,
      description: p.description,
    });
    setSheetOpen(true);
  }
  function confirmToggle() {
    if (!toggling) return;
    const target = toggling;
    startTransition(async () => {
      const res = await setProductActive({ id: target.id, isActive: !target.isActive });
      if (res.status === "error") {
        toast.error(res.error.message);
      } else {
        toast.success(target.isActive ? "Producto desactivado" : "Producto activado");
        router.refresh();
      }
      setToggling(null);
    });
  }

  const { items, total, page, pageSize } = result;

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <ProductFilters includeInactive={includeInactive} canExport={canExport} />
        {canManage ? (
          <Button onClick={openCreate} className="w-full shrink-0 sm:w-auto">
            <Plus />
            Nuevo producto
          </Button>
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
          action={
            canManage && !hasSearch ? (
              <Button onClick={openCreate}>Nuevo producto</Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((p) => (
              <li key={p.id} className={p.isActive ? undefined : "opacity-60"}>
                <Card
                  size="sm"
                  className="stat-glow h-full inset-shadow-(--stat-rim) [--tone:var(--primary)]"
                >
                  <CardContent className="flex h-full flex-col gap-4">
                    <div className="flex items-start gap-3">
                      <span className="bg-card text-primary flex size-11 shrink-0 items-center justify-center rounded-full border">
                        <Bike className="size-5" aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-lg font-medium" title={p.name}>
                          {p.name}
                        </p>
                        <p className="text-muted-foreground truncate text-sm">
                          {[p.brand, p.model, p.year].filter(Boolean).join(" · ") || "—"}
                        </p>
                      </div>
                      {canManage ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="-mt-1 -mr-1"
                              aria-label="Acciones"
                            >
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => openEdit(p)}>
                              <Pencil />
                              Editar
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onSelect={() => setToggling(p)}
                              variant={p.isActive ? "destructive" : "default"}
                            >
                              <Power />
                              {p.isActive ? "Desactivar" : "Activar"}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : null}
                    </div>
                    <p className="mt-auto text-3xl font-bold tracking-tight tabular-nums">
                      {formatCurrency(p.price, currency)}
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground text-sm">
                        {p.interestedCount}{" "}
                        {p.interestedCount === 1
                          ? "prospecto interesado"
                          : "prospectos interesados"}
                      </span>
                      <Badge variant={p.isActive ? "secondary" : "outline"}>
                        {p.isActive ? "Activo" : "Inactivo"}
                      </Badge>
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
          <PaginationControls page={page} pageSize={pageSize} total={total} />
        </>
      )}

      <ProductFormSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        product={editing}
        currency={currency}
      />
      <ConfirmDialog
        open={Boolean(toggling)}
        onOpenChange={(o) => !o && setToggling(null)}
        title={toggling?.isActive ? "Desactivar producto" : "Activar producto"}
        description={
          toggling?.isActive
            ? "El producto dejará de aparecer en formularios. Los prospectos que ya lo tienen como interés lo conservan."
            : "El producto volverá a estar disponible en formularios."
        }
        confirmLabel={toggling?.isActive ? "Desactivar" : "Activar"}
        destructive={Boolean(toggling?.isActive)}
        pending={pending}
        onConfirm={confirmToggle}
      />
    </>
  );
}
