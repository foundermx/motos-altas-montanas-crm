"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowRight,
  GripVertical,
  MoreHorizontal,
  Pencil,
  Plus,
  Power,
  RotateCcw,
  Star,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { OptionSelect } from "@/components/shared/option-select";
import { StatusBadge } from "@/components/shared/status-badge";
import { SubmitButton } from "@/components/shared/submit-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldLabel } from "@/components/ui/field";
import { useDraftDialog } from "@/hooks/use-draft";
import type { ActionResult } from "@/lib/actions/action-result";
import { cn } from "@/lib/utils";

import { reorderStages, setDefaultStage, setStageActive } from "../actions/stage-actions";
import { CATEGORY_LABELS } from "../category-labels";
import type { StageWithUsage } from "../queries/list-stages-with-usage";
import { isClosingCategory } from "../services/stage-rules";
import { StageFormDialog } from "./stage-form-dialog";

const leads = (n: number) => (n === 1 ? "1 prospecto" : `${n} prospectos`);

type RowActions = {
  pending: boolean;
  onEdit: (s: StageWithUsage) => void;
  onDefault: (s: StageWithUsage) => void;
  onToggle: (s: StageWithUsage) => void;
};

/**
 * Pipeline stages: the open ones, dragged into the order of the funnel, and the two ways out. A new
 * order is only a preview until "Guardar orden".
 */
export function StagesTable({ stages }: { stages: StageWithUsage[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // "new" or the id being edited: reopens after a refresh with what was typed (hooks/use-draft.tsx).
  const [target, setTarget] = useDraftDialog<string>("stage-form");
  const editing = stages.find((s) => s.id === target) ?? null;
  const [deactivating, setDeactivating] = useState<StageWithUsage | null>(null);
  /** Order being tried out; `null` = the saved one. */
  const [draft, setDraft] = useState<string[] | null>(null);

  const open = stages.filter((s) => !isClosingCategory(s.category));
  // Sold first, lost last: as the board shows them.
  const closing = [
    ...stages.filter((s) => s.category === "converted"),
    ...stages.filter((s) => s.category === "not_interested"),
  ];
  // A stage added or removed meanwhile makes the draft stale: back to the saved order.
  const usable =
    draft?.length === open.length && draft.every((id) => open.some((s) => s.id === id));
  const ordered = usable ? draft!.map((id) => open.find((s) => s.id === id)!) : open;
  const changed = ordered.some((s, i) => s.id !== open[i]?.id);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function run(fn: () => Promise<ActionResult<unknown>>, message: string, after?: () => void) {
    startTransition(async () => {
      const result = await fn();
      if (result.status === "error") {
        toast.error(result.error.message);
        return;
      }
      toast.success(message);
      after?.();
      router.refresh();
    });
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const ids = ordered.map((s) => s.id);
    setDraft(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
  }

  const actions: RowActions = {
    pending,
    onEdit: (s) => setTarget(s.id),
    onDefault: (s) => run(() => setDefaultStage({ id: s.id }), "Etapa inicial actualizada"),
    onToggle: (s) => {
      if (s.isActive) setDeactivating(s);
      else run(() => setStageActive({ id: s.id, isActive: true }), "Etapa activada");
    },
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground px-5">
          Las etapas se desactivan, nunca se borran. «Cuenta como» dice dónde suma cada una en las
          métricas.
        </p>
        <Button className="max-sm:w-full" onClick={() => setTarget("new")}>
          <Plus />
          Nueva etapa
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Etapas abiertas</CardTitle>
          <CardDescription>Arrástralas en el orden en que avanza un prospecto.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <DndContext
            id="stages"
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={onDragEnd}
          >
            <SortableContext
              items={ordered.map((s) => s.id)}
              strategy={verticalListSortingStrategy}
            >
              <ul className="flex flex-col gap-2">
                {ordered.map((s) => (
                  <SortableStage key={s.id} stage={s} {...actions} />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
          {changed ? (
            <div
              role="region"
              aria-label="Orden sin guardar"
              className="border-primary/40 flex flex-col gap-3 rounded-xl border bg-(--tint) p-4"
            >
              <p className="font-medium">Así quedaría el embudo:</p>
              <div className="flex flex-wrap items-center gap-2">
                {[...ordered, ...closing]
                  .filter((s) => s.isActive)
                  .map((s, i) => (
                    <span key={s.id} className="flex items-center gap-2">
                      {i > 0 ? (
                        <ArrowRight className="text-muted-foreground size-4" aria-hidden />
                      ) : null}
                      <StatusBadge label={s.name} color={s.color} size="sm" />
                    </span>
                  ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <SubmitButton
                  type="button"
                  pending={pending}
                  onClick={() =>
                    run(
                      () => reorderStages({ ids: [...ordered, ...closing].map((s) => s.id) }),
                      "Orden guardado",
                      () => setDraft(null),
                    )
                  }
                >
                  Guardar orden
                </SubmitButton>
                <Button variant="outline" onClick={() => setDraft(null)} disabled={pending}>
                  Descartar
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cierre</CardTitle>
          <CardDescription>Donde termina un prospecto: en venta o perdido.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-2">
            {closing.map((s) => (
              <li key={s.id} className={ROW}>
                <StageBody stage={s} {...actions} />
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <StageFormDialog
        open={target === "new" || editing !== null}
        onOpenChange={(o) => !o && setTarget(null)}
        stage={editing}
        draftKey="stage-form"
      />
      {deactivating ? (
        <DeactivateStageDialog
          stage={deactivating}
          targets={open.filter((s) => s.isActive && s.id !== deactivating.id)}
          pending={pending}
          onClose={() => setDeactivating(null)}
          onConfirm={(moveToStageId) =>
            run(
              () => setStageActive({ id: deactivating.id, isActive: false, moveToStageId }),
              "Etapa desactivada",
              () => setDeactivating(null),
            )
          }
        />
      ) : null}
    </div>
  );
}

const ROW = "bg-card flex items-center gap-3 rounded-xl border px-3 py-2.5";

function SortableStage({ stage, ...actions }: { stage: StageWithUsage } & RowActions) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: stage.id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(ROW, isDragging && "relative z-10 shadow-lg")}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Mover la etapa ${stage.name}`}
        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring -ml-1 flex size-11 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg focus-visible:ring-2 focus-visible:outline-none md:size-9"
      >
        <GripVertical className="size-5" aria-hidden />
      </button>
      <StageBody stage={stage} {...actions} />
    </li>
  );
}

function StageBody({
  stage: s,
  pending,
  onEdit,
  onDefault,
  onToggle,
}: { stage: StageWithUsage } & RowActions) {
  const category = CATEGORY_LABELS[s.category];
  // Saying "Nuevo · cuenta como Nuevo" explains nothing.
  const explains = category.toLowerCase() !== s.name.trim().toLowerCase();
  return (
    <>
      <div className={cn("min-w-0 flex-1", !s.isActive && "opacity-60")}>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge label={s.name} color={s.color} />
          {s.isDefault ? (
            <Badge variant="secondary" className="gap-1">
              <Star className="size-3" />
              Inicial
            </Badge>
          ) : null}
          {s.isActive ? null : <Badge variant="outline">Inactiva</Badge>}
        </div>
        <p className="text-muted-foreground mt-1 text-sm">
          {leads(s.prospectCount)}
          {explains ? ` · Cuenta como ${category}` : ""}
        </p>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="md:size-9"
            aria-label={`Acciones de ${s.name}`}
            disabled={pending}
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => onEdit(s)}>
            <Pencil />
            Editar
          </DropdownMenuItem>
          {!s.isDefault && s.isActive && !isClosingCategory(s.category) ? (
            <DropdownMenuItem onSelect={() => onDefault(s)}>
              <Star />
              Usar como etapa inicial
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant={s.isActive ? "destructive" : "default"}
            disabled={s.isActive && s.isDefault}
            onSelect={() => onToggle(s)}
          >
            {s.isActive ? <Power /> : <RotateCcw />}
            {s.isActive ? (s.isDefault ? "Desactivar (es la inicial)" : "Desactivar") : "Activar"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

/** Says how many leads are in the stage and where they go: an inactive stage leaves the board. */
function DeactivateStageDialog({
  stage,
  targets,
  pending,
  onClose,
  onConfirm,
}: {
  stage: StageWithUsage;
  targets: StageWithUsage[];
  pending: boolean;
  onClose: () => void;
  onConfirm: (moveToStageId: string | null) => void;
}) {
  const closes = isClosingCategory(stage.category);
  const moves = stage.prospectCount > 0 && !closes;
  // Same meaning first: usually where they belong.
  const [target, setTarget] = useState(
    () => targets.find((t) => t.category === stage.category)?.id ?? "",
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>¿Desactivar «{stage.name}»?</DialogTitle>
          <DialogDescription>
            {stage.prospectCount === 0
              ? "No hay prospectos en esta etapa."
              : closes
                ? `${leads(stage.prospectCount)} se quedan en esta etapa como historial.`
                : `Hay ${leads(stage.prospectCount)} en esta etapa.`}{" "}
            Ya no podrá elegirse. Puedes activarla de nuevo cuando quieras.
          </DialogDescription>
        </DialogHeader>
        {moves ? (
          <Field>
            <FieldLabel htmlFor="stage-target" data-required>
              ¿A qué etapa los pasas?
            </FieldLabel>
            <OptionSelect
              id="stage-target"
              value={target}
              onChange={setTarget}
              options={targets.map((t) => ({ value: t.id, label: t.name, color: t.color }))}
              placeholder="Elige la etapa"
            />
          </Field>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancelar
          </Button>
          <SubmitButton
            type="button"
            variant="destructive"
            pending={pending}
            disabled={moves && !target}
            onClick={() => onConfirm(moves ? target : null)}
          >
            {moves ? `Pasar ${leads(stage.prospectCount)} y desactivar` : "Desactivar"}
          </SubmitButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
