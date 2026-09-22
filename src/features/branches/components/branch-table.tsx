"use client";

import { MoreHorizontal, Pencil, Plus, Power } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTableShell } from "@/components/shared/data-table-shell";
import { EmptyState } from "@/components/shared/empty-state";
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
import { Building2 } from "lucide-react";

import { setBranchActive } from "../actions/set-branch-active";
import type { BranchListItem } from "../queries/get-branches";
import { BranchFormSheet, type BranchFormData } from "./branch-form-sheet";

type Props = {
  branches: BranchListItem[];
  /** UI capabilities derived server-side from permissions (server still enforces). */
  canCreate: boolean;
  canUpdate: boolean;
};

export function BranchTable({ branches, canCreate, canUpdate }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<BranchFormData | null>(null);
  const [toggling, setToggling] = useState<BranchListItem | null>(null);

  function openCreate() {
    setEditing(null);
    setSheetOpen(true);
  }
  function openEdit(b: BranchListItem) {
    setEditing({
      id: b.id,
      name: b.name,
      code: b.code,
      address: b.address,
      city: b.city,
      phone: b.phone,
    });
    setSheetOpen(true);
  }
  function confirmToggle() {
    if (!toggling) return;
    const target = toggling;
    startTransition(async () => {
      const result = await setBranchActive({ id: target.id, isActive: !target.isActive });
      if (result.status === "error") {
        toast.error(result.error.message);
      } else {
        toast.success(target.isActive ? "Sucursal desactivada" : "Sucursal activada");
        router.refresh();
      }
      setToggling(null);
    });
  }

  return (
    <>
      <div className="flex items-center justify-end">
        {canCreate ? (
          <Button onClick={openCreate}>
            <Plus />
            Nueva sucursal
          </Button>
        ) : null}
      </div>

      {branches.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="Sin sucursales"
          description="Crea la primera sucursal para empezar a asignar usuarios y prospectos."
          action={canCreate ? <Button onClick={openCreate}>Nueva sucursal</Button> : undefined}
        />
      ) : (
        <DataTableShell>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Código</TableHead>
                <TableHead>Ciudad</TableHead>
                <TableHead>Teléfono</TableHead>
                <TableHead className="text-right">Usuarios</TableHead>
                <TableHead className="text-right">Prospectos</TableHead>
                <TableHead>Estado</TableHead>
                {canUpdate ? <TableHead className="w-10" /> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {branches.map((b) => (
                <TableRow key={b.id} className={b.isActive ? undefined : "opacity-60"}>
                  <TableCell className="font-medium">
                    <Link href={`/branches/${b.id}`} className="hover:underline">
                      {b.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{b.code ?? "—"}</TableCell>
                  <TableCell>{b.city ?? "—"}</TableCell>
                  <TableCell>{b.phone ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{b.memberCount}</TableCell>
                  <TableCell className="text-right tabular-nums">{b.prospectCount}</TableCell>
                  <TableCell>
                    <Badge variant={b.isActive ? "secondary" : "outline"}>
                      {b.isActive ? "Activa" : "Inactiva"}
                    </Badge>
                  </TableCell>
                  {canUpdate ? (
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label="Acciones">
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => openEdit(b)}>
                            <Pencil />
                            Editar
                          </DropdownMenuItem>
                          {canCreate ? (
                            <DropdownMenuItem
                              onSelect={() => setToggling(b)}
                              variant={b.isActive ? "destructive" : "default"}
                            >
                              <Power />
                              {b.isActive ? "Desactivar" : "Activar"}
                            </DropdownMenuItem>
                          ) : null}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DataTableShell>
      )}

      <BranchFormSheet open={sheetOpen} onOpenChange={setSheetOpen} branch={editing} />
      <ConfirmDialog
        open={Boolean(toggling)}
        onOpenChange={(o) => !o && setToggling(null)}
        title={toggling?.isActive ? "Desactivar sucursal" : "Activar sucursal"}
        description={
          toggling?.isActive
            ? "La sucursal dejará de aparecer en formularios y filtros. Los prospectos y usuarios existentes se conservan."
            : "La sucursal volverá a estar disponible."
        }
        confirmLabel={toggling?.isActive ? "Desactivar" : "Activar"}
        destructive={Boolean(toggling?.isActive)}
        pending={pending}
        onConfirm={confirmToggle}
      />
    </>
  );
}
