"use client";

import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  TouchSensor,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
  type PointerSensorOptions,
} from "@dnd-kit/core";
import {
  horizontalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { useRouter } from "next/navigation";
import type { PointerEvent as ReactPointerEvent } from "react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { reorderStages } from "@/features/catalogs/actions/stage-actions";
import { changeProspectStage } from "@/features/prospects/actions/change-prospect-stage";

import { moveCard, moveColumn, type PipelineColumn as ColumnModel } from "../lib/board-state";
import { PipelineCardBody, type StageTarget } from "./pipeline-card";
import { PipelineColumn } from "./pipeline-column";

/**
 * Mouse/pen only: touch is handled by `TouchSensor` (long press) so a finger can still scroll
 * the board without accidentally starting a drag.
 */
class MousePointerSensor extends PointerSensor {
  static activators = [
    {
      eventName: "onPointerDown" as const,
      handler: (
        { nativeEvent: event }: ReactPointerEvent,
        { onActivation }: PointerSensorOptions,
      ) => {
        if (event.pointerType === "touch" || !event.isPrimary || event.button !== 0) return false;
        onActivation?.({ event });
        return true;
      },
    },
  ];
}

/**
 * Pointer position first (natural for mouse/touch), nearest column for keyboard moves.
 * Dragging a column always uses `closestCenter`: the pointer sits inside the dragged column
 * itself, so `pointerWithin` would never report a different drop target.
 */
const collisionDetection: CollisionDetection = (args) => {
  if (args.active.data.current?.type === "column") return closestCenter(args);
  const within = pointerWithin(args);
  return within.length > 0 ? within : closestCenter(args);
};

type Props = {
  stages: ColumnModel[];
  canMove: boolean;
  canReorder: boolean;
  /** Ids of the tenant's inactive stages: the reorder action expects the full list. */
  inactiveStageIds: string[];
};

export function PipelineBoard({ stages, canMove, canReorder, inactiveStageIds }: Props) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  // Server props are the source of truth; local state only holds optimistic moves until refresh.
  const [synced, setSynced] = useState(stages);
  const [columns, setColumns] = useState(stages);
  if (stages !== synced) {
    setSynced(stages);
    setColumns(stages);
  }
  const [activeId, setActiveId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(MousePointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const targets: StageTarget[] = columns.map((c) => ({ id: c.id, name: c.name, color: c.color }));
  const activeColumn = activeId
    ? columns.find((c) => c.prospects.some((p) => p.id === activeId))
    : null;
  const activeCard = activeColumn?.prospects.find((p) => p.id === activeId) ?? null;

  function move(prospectId: string, toStageId: string) {
    if (!canMove) return;
    const result = moveCard(columns, prospectId, toStageId, {
      daysInStage: 0,
      stageChangedAt: new Date(),
    });
    if (!result) return;
    const toName = columns.find((c) => c.id === toStageId)?.name ?? "";
    setColumns(result.columns);

    startTransition(async () => {
      const res = await changeProspectStage({ prospectId, stageId: toStageId });
      if (res.status === "error") {
        // Revert only this card; other optimistic moves in flight stay untouched.
        setColumns(
          (current) => moveCard(current, prospectId, result.fromStageId)?.columns ?? current,
        );
        toast.error(res.error.message);
        return;
      }
      toast.success(`Prospecto movido a ${toName}`);
      router.refresh();
    });
  }

  function reorder(activeId: string, overId: string) {
    if (!canReorder) return;
    const next = moveColumn(columns, activeId, overId);
    if (!next) return;
    const previous = columns;
    setColumns(next);

    startTransition(async () => {
      const res = await reorderStages({
        ids: [...next.map((c) => c.id), ...inactiveStageIds],
      });
      if (res.status === "error") {
        setColumns(previous);
        toast.error(res.error.message);
        return;
      }
      toast.success("Orden de etapas actualizado");
      router.refresh();
    });
  }

  function onDragStart(event: DragStartEvent) {
    setActiveId(String(event.active.id));
  }

  function onDragEnd(event: DragEndEvent) {
    setActiveId(null);
    const { active, over } = event;
    if (!over) return;
    if (active.data.current?.type === "column") {
      reorder(String(active.id), String(over.id));
      return;
    }
    const fromStageId = active.data.current?.stageId as string | undefined;
    const toStageId = String(over.id);
    if (!fromStageId || fromStageId === toStageId) return;
    move(String(active.id), toStageId);
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveId(null)}
      accessibility={{
        announcements: {
          onDragStart: ({ active }) => `Arrastrando ${active.id}.`,
          onDragOver: ({ over }) =>
            over
              ? `Sobre la etapa ${targets.find((t) => t.id === over.id)?.name ?? ""}.`
              : "Fuera de una etapa.",
          onDragEnd: ({ over }) =>
            over
              ? `Soltado en ${targets.find((t) => t.id === over.id)?.name ?? ""}.`
              : "Movimiento cancelado.",
          onDragCancel: () => "Movimiento cancelado.",
        },
        screenReaderInstructions: {
          draggable:
            "Presiona espacio para tomar la tarjeta, usa las flechas para moverla a otra etapa y espacio para soltar. Escape cancela.",
        },
      }}
    >
      <div
        className="flex h-[calc(100svh-11.5rem)] min-h-[24rem] snap-x snap-mandatory gap-3 overflow-x-auto pb-2 md:snap-none"
        role="list"
        aria-label="Etapas del pipeline"
      >
        <SortableContext items={columns.map((c) => c.id)} strategy={horizontalListSortingStrategy}>
          {columns.map((column) => (
            <PipelineColumn
              key={column.id}
              column={column}
              stages={targets}
              canMove={canMove}
              canReorder={canReorder}
              onMove={move}
            />
          ))}
        </SortableContext>
      </div>
      <DragOverlay dropAnimation={null}>
        {activeCard && activeColumn ? (
          <div className="w-[264px]">
            <PipelineCardBody
              card={activeCard}
              stageId={activeColumn.id}
              stages={targets}
              canMove={false}
              onMove={() => undefined}
              overlay
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
