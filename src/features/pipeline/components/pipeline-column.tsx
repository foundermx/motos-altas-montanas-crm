"use client";

import { useDroppable } from "@dnd-kit/core";
import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { StatusBadge } from "@/components/shared/status-badge";
import { cn } from "@/lib/utils";

import {
  isTerminalCategory,
  PIPELINE_COLUMN_LIMIT,
  type PipelineColumn as ColumnModel,
} from "../lib/board-state";
import { PipelineCard, type StageTarget } from "./pipeline-card";

type Props = {
  column: ColumnModel;
  stages: StageTarget[];
  canMove: boolean;
  onMove: (prospectId: string, toStageId: string) => void;
};

export function PipelineColumn({ column, stages, canMove, onMove }: Props) {
  const { setNodeRef, isOver, active } = useDroppable({ id: column.id, disabled: !canMove });
  const terminal = isTerminalCategory(column.category);
  const fromHere = active?.data.current?.stageId === column.id;
  const showAll = column.total > PIPELINE_COLUMN_LIMIT;

  return (
    <section
      ref={setNodeRef}
      aria-label={`${column.name} (${column.total})`}
      className={cn(
        "bg-muted/40 flex max-h-full w-[280px] shrink-0 snap-start flex-col rounded-xl border",
        terminal && "bg-muted/20 border-dashed",
        isOver && !fromHere && "ring-primary/50 bg-primary/5 ring-2",
      )}
    >
      <header
        className={cn(
          "flex items-center justify-between gap-2 px-3 py-2",
          terminal && "opacity-70",
        )}
      >
        <StatusBadge label={column.name} color={column.color} />
        <span className="text-muted-foreground text-xs font-medium tabular-nums">
          {column.total}
        </span>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
        {column.prospects.length === 0 ? (
          <p className="text-muted-foreground rounded-lg border border-dashed px-2 py-6 text-center text-xs">
            {isOver && !fromHere ? "Suelta aquí" : "Sin prospectos"}
          </p>
        ) : (
          column.prospects.map((card) => (
            <PipelineCard
              key={card.id}
              card={card}
              stageId={column.id}
              stages={stages}
              canMove={canMove}
              onMove={onMove}
            />
          ))
        )}
        {showAll ? (
          <Link
            href={`/prospects?stageId=${column.id}`}
            className="text-primary hover:bg-muted inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium"
          >
            Ver todos ({column.total})
            <ArrowRight className="size-3" aria-hidden />
          </Link>
        ) : null}
      </div>
    </section>
  );
}
