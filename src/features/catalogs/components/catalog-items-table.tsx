"use client";

import { ArrowDown, ArrowUp, Pencil, Plus, Power } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTableShell } from "@/components/shared/data-table-shell";
import type { SelectOption } from "@/components/shared/option-select";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { CatalogType } from "@/db/schema/catalogs";
import type { ActionResult } from "@/lib/actions/action-result";

import { reorderCatalogItems, setCatalogItemActive } from "../actions/catalog-item-actions";
import { CATALOG_TYPE_USAGE_LABEL } from "../catalog-type-labels";
import type { CatalogItemWithUsage } from "../queries/list-catalog-items-with-usage";

import { CatalogItemFormDialog, type CatalogItemFormData } from "./catalog-item-form-dialog";

export function CatalogItemsTable({
  type,
  items,
  stageOptions,
}: {
  type: CatalogType;
  items: CatalogItemWithUsage[];
  /** Interaction outcomes: stages an outcome may lead to. */
  stageOptions?: SelectOption[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CatalogItemFormData | null>(null);
  const [toggling, setToggling] = useState<CatalogItemWithUsage | null>(null);

  function run(fn: () => Promise<ActionResult<unknown>>, message: string) {
    startTransition(async () => {
      const result = await fn();
      if (result.status === "error") toast.error(result.error.message);
      else {
        toast.success(message);
        router.refresh();
      }
    });
  }

  function move(index: number, delta: -1 | 1) {
    const ids = items.map((s) => s.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    const [id] = ids.splice(index, 1);
    ids.splice(target, 0, id!);
    run(() => reorderCatalogItems({ type, ids }), "Orden actualizado");
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-end">
        <Button
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          <Plus />
          Agregar
        </Button>
      </div>
      <DataTableShell>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-24">Orden</TableHead>
              <TableHead>Etiqueta</TableHead>
              <TableHead className="text-right">{CATALOG_TYPE_USAGE_LABEL[type]}</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item, i) => (
              <TableRow key={item.id} className={item.isActive ? undefined : "opacity-60"}>
                <TableCell>
                  <div className="flex items-center gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label="Subir"
                      disabled={pending || i === 0}
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label="Bajar"
                      disabled={pending || i === items.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown />
                    </Button>
                  </div>
                </TableCell>
                <TableCell>
                  {item.color ? (
                    <StatusBadge label={item.label} color={item.color} />
                  ) : (
                    <span className="font-medium">{item.label}</span>
                  )}
                  {item.stageName ? (
                    <span className="text-muted-foreground ml-2 text-sm">
                      Lleva a {item.stageName}
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className="text-right tabular-nums">{item.usageCount}</TableCell>
                <TableCell>
                  <Badge variant={item.isActive ? "secondary" : "outline"}>
                    {item.isActive ? "Activo" : "Inactivo"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex items-center justify-end gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Editar"
                      disabled={pending}
                      onClick={() => {
                        setEditing({
                          id: item.id,
                          label: item.label,
                          color: item.color,
                          stageId: item.stageId,
                        });
                        setFormOpen(true);
                      }}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={item.isActive ? "Desactivar" : "Activar"}
                      title={item.isActive ? "Desactivar" : "Activar"}
                      disabled={pending}
                      onClick={() => setToggling(item)}
                    >
                      <Power />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </DataTableShell>

      <CatalogItemFormDialog
        type={type}
        open={formOpen}
        onOpenChange={setFormOpen}
        item={editing}
        stageOptions={stageOptions}
      />
      <ConfirmDialog
        open={Boolean(toggling)}
        onOpenChange={(o) => !o && setToggling(null)}
        title={toggling?.isActive ? "Desactivar elemento" : "Activar elemento"}
        description={
          toggling?.isActive
            ? "Los registros existentes lo conservan; dejará de ofrecerse en formularios y filtros."
            : "Volverá a estar disponible en formularios y filtros."
        }
        confirmLabel={toggling?.isActive ? "Desactivar" : "Activar"}
        destructive={Boolean(toggling?.isActive)}
        pending={pending}
        onConfirm={() => {
          if (!toggling) return;
          const t = toggling;
          run(
            () => setCatalogItemActive({ type, id: t.id, isActive: !t.isActive }),
            t.isActive ? "Elemento desactivado" : "Elemento activado",
          );
          setToggling(null);
        }}
      />
    </div>
  );
}
