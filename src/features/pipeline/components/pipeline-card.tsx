"use client";

import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { AlertCircle, CalendarClock, MoreHorizontal, Phone, Bike } from "lucide-react";
import Link from "next/link";

import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TemperatureBadge } from "@/features/prospects/components/temperature-badge";
import { formatFolio } from "@/features/prospects/prospect-labels";
import { formatDate } from "@/lib/utils/format";
import { cn } from "@/lib/utils";

import { formatDaysInStage, type PipelineCard as CardModel } from "../lib/board-state";

export type StageTarget = { id: string; name: string; color: string };

type Props = {
  card: CardModel;
  stageId: string;
  /** Every active stage, for the "Mover a…" fallback menu. */
  stages: StageTarget[];
  canMove: boolean;
  onMove: (prospectId: string, toStageId: string) => void;
};

/** Presentational body shared by the draggable card and the drag overlay. */
export function PipelineCardBody({
  card,
  stageId,
  stages,
  canMove,
  onMove,
  dragging = false,
  overlay = false,
}: Props & { dragging?: boolean; overlay?: boolean }) {
  return (
    <div
      className={cn(
        "bg-card text-card-foreground flex flex-col gap-2 rounded-2xl p-4 text-base shadow-(--card-shadow)",
        card.hasOverdueFollowUp && "ring-destructive/40 ring-1",
        dragging && "opacity-40",
        overlay && "ring-primary/40 shadow-lg ring-2",
      )}
    >
      <div className="flex items-start justify-between gap-1">
        <Link
          href={`/prospects/${card.id}`}
          className="min-w-0 truncate font-medium hover:underline"
          title={card.fullName}
          draggable={false}
        >
          {card.fullName}
        </Link>
        {canMove && !overlay ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-xs"
                className="-mt-1 -mr-1.5 shrink-0"
                aria-label={`Mover a ${card.fullName}`}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Mover a…</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {stages.map((s) => (
                <DropdownMenuItem
                  key={s.id}
                  disabled={s.id === stageId}
                  onSelect={() => onMove(card.id, s.id)}
                >
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: s.color }}
                    aria-hidden
                  />
                  {s.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>

      <div className="flex items-center gap-1.5">
        <span className="text-muted-foreground text-sm">{formatFolio(card.folio)}</span>
        <TemperatureBadge temperature={card.temperature} size="sm" />
      </div>

      {card.phone ? (
        <div className="text-muted-foreground flex items-center gap-2 text-sm">
          <Phone className="size-4 shrink-0" aria-hidden />
          <span className="truncate">{card.phone}</span>
        </div>
      ) : null}

      {card.primaryProductName ? (
        <div className="text-muted-foreground flex items-center gap-2 text-sm">
          <Bike className="size-4 shrink-0" aria-hidden />
          <span className="truncate">{card.primaryProductName}</span>
        </div>
      ) : null}

      <div className="flex items-center gap-2 text-sm">
        {card.assignedUserName ? (
          <>
            <UserAvatar name={card.assignedUserName} className="size-6" />
            <span className="truncate">{card.assignedUserName}</span>
          </>
        ) : (
          <span className="text-muted-foreground italic">Sin asignar</span>
        )}
      </div>

      <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-sm">
        <span>{formatDaysInStage(card.daysInStage)}</span>
        {card.nextFollowUpAt ? (
          <span
            className={cn(
              "inline-flex items-center gap-1",
              card.hasOverdueFollowUp && "text-destructive font-medium",
            )}
            title={card.hasOverdueFollowUp ? "Seguimiento vencido" : "Próximo seguimiento"}
          >
            {card.hasOverdueFollowUp ? (
              <AlertCircle className="size-4" aria-label="Seguimiento vencido" />
            ) : (
              <CalendarClock className="size-4" aria-hidden />
            )}
            {formatDate(card.nextFollowUpAt)}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** Draggable wrapper. Pointer drag from anywhere on the card; keyboard drag when the card is focused. */
export function PipelineCard(props: Props) {
  const { card, stageId, canMove } = props;
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, isDragging } =
    useDraggable({
      id: card.id,
      data: { stageId },
      disabled: !canMove,
    });

  return (
    <div
      ref={(node) => {
        setNodeRef(node);
        setActivatorNodeRef(node);
      }}
      style={{ transform: CSS.Translate.toString(transform), touchAction: "manipulation" }}
      className={cn(
        "outline-none",
        canMove && "focus-visible:ring-ring/50 cursor-grab rounded-2xl focus-visible:ring-3",
        isDragging && "cursor-grabbing",
      )}
      {...(canMove ? attributes : {})}
      {...(canMove ? listeners : {})}
    >
      <PipelineCardBody {...props} dragging={isDragging} />
    </div>
  );
}
