"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { cn } from "@/lib/utils";

import { PIPELINE_COLUMN_LIMIT, type PipelineColumn } from "../lib/board-state";
import { PipelineCardBody, type StageTarget } from "./pipeline-card";

type Props = {
  columns: PipelineColumn[];
  stages: StageTarget[];
  canMove: boolean;
  onMove: (prospectId: string, toStageId: string) => void;
};

/** The pipeline on a phone: one stage at a time, picked from chips with their count. */
export function PipelineStageList({ columns, stages, canMove, onMove }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected =
    columns.find((c) => c.id === selectedId) ?? columns.find((c) => c.total > 0) ?? columns[0];
  if (!selected) return null;

  return (
    <div className="flex flex-col gap-3 md:hidden">
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Etapas">
        {columns.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={c.id === selected.id}
            onClick={() => setSelectedId(c.id)}
            className={cn(
              "flex h-11 shrink-0 items-center gap-2 rounded-full border px-4",
              c.id === selected.id
                ? "border-foreground bg-foreground text-background font-medium"
                : "bg-card",
            )}
          >
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: c.color }}
              aria-hidden
            />
            {c.name}
            <span className="tabular-nums opacity-70">{c.total}</span>
          </button>
        ))}
      </div>
      {selected.prospects.length === 0 ? (
        <p className="text-muted-foreground rounded-2xl border border-dashed py-10 text-center">
          Sin prospectos en {selected.name}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {selected.prospects.map((card) => (
            <li key={card.id}>
              <PipelineCardBody
                card={card}
                stageId={selected.id}
                stages={stages}
                canMove={canMove}
                onMove={onMove}
                touch
              />
            </li>
          ))}
        </ul>
      )}
      {selected.total > PIPELINE_COLUMN_LIMIT ? (
        <Link
          href={`/prospects?stageId=${selected.id}`}
          className="inline-flex min-h-11 items-center justify-center gap-1 font-medium"
        >
          Ver todos ({selected.total})
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}
