"use client";

import { MoreHorizontal, Pencil, Plus, Power } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { PhoneLink } from "@/components/shared/phone-link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Building2 } from "lucide-react";
import { useDraftDialog } from "@/hooks/use-draft";

import { setBranchActive } from "../actions/set-branch-active";
import type { BranchListItem } from "../queries/get-branches";
import { BranchFormSheet } from "./branch-form-sheet";

type Props = {
  branches: BranchListItem[];
  /** UI capabilities derived server-side from permissions (server still enforces). */
  canCreate: boolean;
  canUpdate: boolean;
};

export function BranchTable({ branches, canCreate, canUpdate }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // "new" or the id being edited: reopens after a refresh with what was typed (hooks/use-draft.tsx).
  const [target, setTarget] = useDraftDialog<string>("branch-form");
  const editing = branches.find((b) => b.id === target) ?? null;
  const [toggling, setToggling] = useState<BranchListItem | null>(null);

  function openCreate() {
    setTarget("new");
  }
  function openEdit(b: BranchListItem) {
    setTarget(b.id);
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
      <PageHeader
        description={
          canCreate || canUpdate
            ? "Administra las sucursales de la organización."
            : "Consulta las sucursales de la organización."
        }
        actions={
          canCreate ? (
            <Button onClick={openCreate}>
              <Plus />
              Nueva sucursal
            </Button>
          ) : undefined
        }
      />

      {branches.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="Sin sucursales"
          description="Crea la primera sucursal para empezar a asignar usuarios y prospectos."
          action={canCreate ? <Button onClick={openCreate}>Nueva sucursal</Button> : undefined}
        />
      ) : (
        <ul className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {branches.map((b) => (
            <li key={b.id} className={b.isActive ? undefined : "opacity-60"}>
              <Card className="h-full">
                <CardContent className="flex h-full flex-col gap-5">
                  <div className="flex items-start gap-3">
                    <span className="bg-muted text-muted-foreground flex size-12 shrink-0 items-center justify-center rounded-full border">
                      <Building2 className="size-6" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/branches/${b.id}`}
                        className="text-xl font-medium hover:underline"
                      >
                        {b.name}
                      </Link>
                      <p className="text-muted-foreground text-sm">
                        {[b.code, b.city].filter(Boolean).join(" · ") || "—"}
                      </p>
                    </div>
                    <Badge variant={b.isActive ? "secondary" : "outline"}>
                      {b.isActive ? "Activa" : "Inactiva"}
                    </Badge>
                    {canUpdate ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="-mt-1.5 -mr-1.5"
                            aria-label="Acciones"
                          >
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
                    ) : null}
                  </div>
                  {b.phone ? <PhoneLink phone={b.phone} name={b.name} /> : null}
                  <dl className="mt-auto grid grid-cols-2 gap-3">
                    <div className="rounded-2xl border px-4 py-3">
                      <dt className="text-muted-foreground text-sm">Usuarios</dt>
                      <dd className="text-3xl font-bold tracking-tight tabular-nums">
                        {b.memberCount}
                      </dd>
                    </div>
                    <div className="rounded-2xl border px-4 py-3">
                      <dt className="text-muted-foreground text-sm">Prospectos</dt>
                      <dd className="text-3xl font-bold tracking-tight tabular-nums">
                        {b.prospectCount}
                      </dd>
                    </div>
                  </dl>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <BranchFormSheet
        open={target === "new" || editing !== null}
        onOpenChange={(o) => !o && setTarget(null)}
        branch={editing}
        draftKey="branch-form"
      />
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
