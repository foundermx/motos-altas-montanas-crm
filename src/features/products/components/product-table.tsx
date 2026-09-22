"use client";

import { MoreHorizontal, Package, Pencil, Plus, Power } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTableShell } from "@/components/shared/data-table-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { PaginationControls } from "@/components/shared/pagination-controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
          <Button onClick={openCreate} className="w-full sm:w-auto">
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
          <DataTableShell>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Marca</TableHead>
                  <TableHead>Modelo</TableHead>
                  <TableHead className="text-right">Año</TableHead>
                  <TableHead className="text-right">Precio</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Prospectos interesados</TableHead>
                  {canManage ? <TableHead className="w-10" /> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((p) => (
                  <TableRow key={p.id} className={p.isActive ? undefined : "opacity-60"}>
                    <TableCell className="font-medium">{p.name}</TableCell>
                    <TableCell>{p.brand ?? "—"}</TableCell>
                    <TableCell>{p.model ?? "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{p.year ?? "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCurrency(p.price, currency)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={p.isActive ? "secondary" : "outline"}>
                        {p.isActive ? "Activo" : "Inactivo"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{p.interestedCount}</TableCell>
                    {canManage ? (
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm" aria-label="Acciones">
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
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </DataTableShell>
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
