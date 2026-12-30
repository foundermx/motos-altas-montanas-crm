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
import { useDraftDialog } from "@/hooks/use-draft";
import { changeProspectStage } from "@/features/prospects/actions/change-prospect-stage";
import { CancelProspectDialog } from "@/features/prospects/components/cancel-prospect-dialog";
import {
  CANCEL_FORBIDDEN_MESSAGE,
  CANCELLED_CATEGORY,
} from "@/features/prospects/services/cancel-rules";
import {
  isConversion,
  isReopening,
  REOPEN_FORBIDDEN_MESSAGE,
  stageConversionBlocker,
} from "@/features/prospects/services/convert-rules";
import {
  advancesWithoutContact,
  backToNewNeedsReason,
  NEEDS_CONTACT_MESSAGE,
} from "@/features/prospects/services/stage-history-rules";

import { moveCard, moveColumn, type PipelineColumn as ColumnModel } from "../lib/board-state";
import { PipelineCardBody, type StageTarget } from "./pipeline-card";
import { PipelineColumn } from "./pipeline-column";
import { PipelineStageList } from "./pipeline-stage-list";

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
  /** Managers and admins may take a sale out of Convertido; the server enforces it too. */
  canReopenConverted: boolean;
  canReorder: boolean;
  /** Ids of the tenant's inactive stages: the reorder action expects the full list. */
  inactiveStageIds: string[];
  /** A lead is cancelled by its seller or, with `prospects:cancel_any`, by a manager. */
  currentUserId: string;
  canCancelAny: boolean;
};

const CANCEL_DRAFT = "pipeline:cancel";

/** A move waiting for its written reason: cancelling, or a contacted lead back to Nuevo (40). */
type PendingCancel = {
  kind: "cancel" | "back_to_new";
  prospectId: string;
  toStageId: string;
  name: string;
  stageName: string;
};

export function PipelineBoard({
  stages,
  canMove,
  canReopenConverted,
  canReorder,
  inactiveStageIds,
  currentUserId,
  canCancelAny,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // The move waiting for its reason survives a refresh, reason included (hooks/use-draft.tsx).
  const [pendingCancel, setPendingCancel] = useDraftDialog<string>(CANCEL_DRAFT);
  const cancelling = pendingCancel ? (JSON.parse(pendingCancel) as PendingCancel) : null;
  const setCancelling = (next: PendingCancel | null) =>
    setPendingCancel(next && JSON.stringify(next));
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

  /** `reason`: the cancellation reason, or why a contacted lead goes back to Nuevo. */
  function move(prospectId: string, toStageId: string, reason?: string) {
    if (!canMove) return;
    const target = columns.find((c) => c.id === toStageId);
    const card = columns.flatMap((c) => c.prospects).find((p) => p.id === prospectId);
    const fromColumn = columns.find((c) => c.prospects.some((p) => p.id === prospectId));
    // Same rules as `applyStageChange`, checked first so the card never jumps and comes back.
    if (target && fromColumn && card) {
      const blocker = isConversion(fromColumn.category, target.category)
        ? stageConversionBlocker(card)
        : isReopening(fromColumn.category, target.category) && !canReopenConverted
          ? REOPEN_FORBIDDEN_MESSAGE
          : null;
      const noContact = advancesWithoutContact(target.category, card.hasContact ? 1 : 0);
      if (blocker || noContact) {
        toast.error(blocker ?? NEEDS_CONTACT_MESSAGE);
        return;
      }
    }
    const cancels =
      target?.category === CANCELLED_CATEGORY && fromColumn?.category !== CANCELLED_CATEGORY;
    if (
      target &&
      fromColumn &&
      card &&
      reason === undefined &&
      backToNewNeedsReason(fromColumn.category, target.category, card.hasContact)
    ) {
      setCancelling({
        kind: "back_to_new",
        prospectId,
        toStageId,
        name: card.fullName,
        stageName: target.name,
      });
      return;
    }
    if (target && cancels && reason === undefined) {
      if (card?.assignedUserId !== currentUserId && !canCancelAny) {
        toast.error(CANCEL_FORBIDDEN_MESSAGE);
        return;
      }
      setCancelling({
        kind: "cancel",
        prospectId,
        toStageId,
        name: card?.fullName ?? "",
        stageName: target.name,
      });
      return;
    }
    const result = moveCard(columns, prospectId, toStageId, {
      daysInStage: 0,
      stageChangedAt: new Date(),
    });
    if (!result) return;
    const toName = columns.find((c) => c.id === toStageId)?.name ?? "";
    setColumns(result.columns);

    startTransition(async () => {
      const res = await changeProspectStage({
        prospectId,
        stageId: toStageId,
        ...(cancels ? { lostReason: reason } : { note: reason }),
      });
      setCancelling(null);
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
      // Fixed id: dnd-kit's own counter differs between server and browser.
      id="pipeline"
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
      <PipelineStageList columns={columns} stages={targets} canMove={canMove} onMove={move} />
      {/* The only scroll area, both ways: columns grow with their cards. */}
      <div
        className="relative hidden h-[calc(100svh-12.5rem)] min-h-[24rem] gap-2 overflow-auto pb-2 md:flex"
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
          <div className="w-[244px]">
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
      <CancelProspectDialog
        kind={cancelling?.kind}
        open={cancelling !== null}
        onOpenChange={(open) => {
          if (!open) setCancelling(null);
        }}
        draftKey={CANCEL_DRAFT}
        prospectName={cancelling?.name ?? ""}
        stageName={cancelling?.stageName ?? ""}
        pending={pending}
        onConfirm={(reason) => {
          if (cancelling) move(cancelling.prospectId, cancelling.toStageId, reason);
        }}
      />
    </DndContext>
  );
}
