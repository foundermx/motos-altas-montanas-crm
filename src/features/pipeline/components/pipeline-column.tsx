"use client";

import { useDroppable } from "@dnd-kit/core";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowRight, GripVertical } from "lucide-react";
import Link from "next/link";

import { StatusBadge } from "@/components/shared/status-badge";
import { cn } from "@/lib/utils";

import { PIPELINE_COLUMN_LIMIT, type PipelineColumn as ColumnModel } from "../lib/board-state";
import { PipelineCard, type StageTarget } from "./pipeline-card";

type Props = {
  column: ColumnModel;
  stages: StageTarget[];
  canMove: boolean;
  canReorder: boolean;
  onMove: (prospectId: string, toStageId: string) => void;
};

export function PipelineColumn({ column, stages, canMove, canReorder, onMove }: Props) {
  // Two roles for the same column: drop target for cards, sortable item for stage reordering.
  const {
    setNodeRef: setDropRef,
    isOver,
    active,
  } = useDroppable({
    id: column.id,
    disabled: !canMove,
  });
  const {
    attributes,
    listeners,
    setNodeRef: setSortRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: column.id, data: { type: "column" }, disabled: !canReorder });
  const fromHere = active?.data.current?.stageId === column.id;
  const draggingColumn = active?.data.current?.type === "column";
  const showAll = column.total > PIPELINE_COLUMN_LIMIT;
  // An empty stage folds to a strip (still a drop target) and leaves the room to the others.
  const folded = column.total === 0;

  return (
    <section
      ref={(node) => {
        setDropRef(node);
        setSortRef(node);
      }}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      aria-label={`${column.name} (${column.total})`}
      className={cn(
        "bg-foreground/4 flex min-h-full shrink-0 flex-col rounded-2xl",
        folded ? "w-12" : "w-[260px]",
        isOver && !fromHere && !draggingColumn && "ring-foreground/40 ring-2",
        isDragging && "opacity-40",
      )}
    >
      <header
        className={cn(
          // Sticks inside the board's only scroll area; opaque so cards pass under it.
          "sticky top-0 z-10 flex items-center justify-between gap-2 rounded-2xl bg-[color-mix(in_oklch,var(--foreground)_4%,var(--panel))] px-3 py-2.5",
          folded && "h-full flex-col-reverse justify-end px-0 [writing-mode:vertical-rl]",
        )}
      >
        <div className="flex min-w-0 items-center gap-1">
          {canReorder ? (
            <button
              type="button"
              ref={setActivatorNodeRef}
              {...attributes}
              {...listeners}
              aria-label={`Reordenar etapa ${column.name}`}
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring -ml-1 cursor-grab rounded p-0.5 focus-visible:ring-2 focus-visible:outline-none"
            >
              <GripVertical className="size-5" aria-hidden />
            </button>
          ) : null}
          <StatusBadge label={column.name} color={column.color} />
        </div>
        <span
          className={cn(
            "text-base font-bold tabular-nums",
            folded && "[writing-mode:horizontal-tb]",
          )}
        >
          {column.total}
        </span>
      </header>

      {folded ? null : (
        <div className="flex flex-col gap-2 px-2 pb-2">
          {column.prospects.map((card) => (
            <PipelineCard
              key={card.id}
              card={card}
              stageId={column.id}
              stages={stages}
              canMove={canMove}
              onMove={onMove}
            />
          ))}
          {showAll ? (
            <Link
              href={`/prospects?stageId=${column.id}`}
              className="hover:bg-card inline-flex items-center justify-center gap-1 rounded-full px-3 py-2 text-sm font-medium"
            >
              Ver todos ({column.total})
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          ) : null}
        </div>
      )}
    </section>
  );
}
