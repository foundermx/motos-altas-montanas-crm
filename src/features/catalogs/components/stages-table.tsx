"use client";

import { ArrowDown, ArrowUp, Pencil, Plus, Power, Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTableShell } from "@/components/shared/data-table-shell";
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
import type { ActionResult } from "@/lib/actions/action-result";

import { reorderStages, setDefaultStage, setStageActive } from "../actions/stage-actions";
import { CATEGORY_LABELS } from "../category-labels";
import type { StageWithUsage } from "../queries/list-stages-with-usage";
import { StageFormDialog, type StageFormData } from "./stage-form-dialog";

export function StagesTable({ stages }: { stages: StageWithUsage[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StageFormData | null>(null);
  const [toggling, setToggling] = useState<StageWithUsage | null>(null);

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
    const ids = stages.map((s) => s.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    const [id] = ids.splice(index, 1);
    ids.splice(target, 0, id!);
    run(() => reorderStages({ ids }), "Orden actualizado");
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground px-5 text-sm">
          El orden define el embudo. Las etapas se desactivan, nunca se borran.
        </p>
        <Button
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          <Plus />
          Nueva etapa
        </Button>
      </div>
      <DataTableShell>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-24">Orden</TableHead>
              <TableHead>Etapa</TableHead>
              <TableHead>Categoría</TableHead>
              <TableHead className="text-right">Prospectos</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="w-32" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {stages.map((s, i) => (
              <TableRow key={s.id} className={s.isActive ? undefined : "opacity-60"}>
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
                      disabled={pending || i === stages.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown />
                    </Button>
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <StatusBadge label={s.name} color={s.color} />
                    {s.isDefault ? (
                      <Badge variant="secondary" className="gap-1">
                        <Star className="size-3" />
                        Por defecto
                      </Badge>
                    ) : null}
                  </div>
                </TableCell>
                <TableCell>{CATEGORY_LABELS[s.category]}</TableCell>
                <TableCell className="text-right tabular-nums">{s.prospectCount}</TableCell>
                <TableCell>
                  <Badge variant={s.isActive ? "secondary" : "outline"}>
                    {s.isActive ? "Activa" : "Inactiva"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex items-center justify-end gap-0.5">
                    {!s.isDefault && s.isActive ? (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Marcar por defecto"
                        title="Marcar por defecto"
                        disabled={pending}
                        onClick={() =>
                          run(() => setDefaultStage({ id: s.id }), "Etapa por defecto actualizada")
                        }
                      >
                        <Star />
                      </Button>
                    ) : null}
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Editar"
                      disabled={pending}
                      onClick={() => {
                        setEditing({
                          id: s.id,
                          name: s.name,
                          color: s.color,
                          category: s.category,
                          isDefault: s.isDefault,
                          isActive: s.isActive,
                        });
                        setFormOpen(true);
                      }}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={s.isActive ? "Desactivar" : "Activar"}
                      title={s.isActive ? "Desactivar" : "Activar"}
                      disabled={pending || (s.isActive && s.isDefault)}
                      onClick={() => setToggling(s)}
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

      <StageFormDialog open={formOpen} onOpenChange={setFormOpen} stage={editing} />
      <ConfirmDialog
        open={Boolean(toggling)}
        onOpenChange={(o) => !o && setToggling(null)}
        title={toggling?.isActive ? "Desactivar etapa" : "Activar etapa"}
        description={
          toggling?.isActive
            ? `${toggling.prospectCount} prospectos permanecen en esta etapa, pero ya no podrá elegirse para otros.`
            : "La etapa volverá a estar disponible en el pipeline."
        }
        confirmLabel={toggling?.isActive ? "Desactivar" : "Activar"}
        destructive={Boolean(toggling?.isActive)}
        pending={pending}
        onConfirm={() => {
          if (!toggling) return;
          const t = toggling;
          run(
            () => setStageActive({ id: t.id, isActive: !t.isActive }),
            t.isActive ? "Etapa desactivada" : "Etapa activada",
          );
          setToggling(null);
        }}
      />
    </div>
  );
}
