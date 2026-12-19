"use client";

import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { ArrowRightLeft, MessageCircle, MoreHorizontal, Phone } from "lucide-react";
import Link from "next/link";

import { PhoneActions } from "@/components/shared/phone-link";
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
import { buildWhatsAppLink } from "@/lib/integrations/whatsapp/link";
import { cn } from "@/lib/utils";
import { formatDateTime, formatRelative } from "@/lib/utils/format";
import { formatPhone, telHref } from "@/lib/utils/phone";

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

/** Presentational body shared by the draggable card, the drag overlay and the phone list. */
export function PipelineCardBody({
  card,
  stageId,
  stages,
  canMove,
  onMove,
  dragging = false,
  overlay = false,
  touch = false,
}: Props & {
  dragging?: boolean;
  overlay?: boolean;
  /** Phone list: no drag, so moving and contacting get their own 44px buttons. */
  touch?: boolean;
}) {
  const overdue = card.hasOverdueFollowUp && card.nextFollowUpAt !== null;
  const menu =
    canMove && !overlay ? (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {touch ? (
            <Button variant="outline" className="flex-1" aria-label={`Mover a ${card.fullName}`}>
              <ArrowRightLeft />
              Mover a
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="icon-xs"
              className="-mt-1.5 -mr-2 shrink-0"
              aria-label={`Mover a ${card.fullName}`}
            >
              <MoreHorizontal />
            </Button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {card.phone && !touch ? (
            <>
              <DropdownMenuItem asChild>
                <a href={telHref(card.phone)}>
                  <Phone />
                  Llamar al {formatPhone(card.phone)}
                </a>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a
                  href={buildWhatsAppLink(card.phone) ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle />
                  WhatsApp
                </a>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          ) : null}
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
    ) : null;

  return (
    <div
      data-testid="pipeline-card"
      className={cn(
        "bg-card text-card-foreground flex flex-col gap-1 rounded-xl border px-3 py-2.5 text-sm",
        dragging && "opacity-40",
        overlay && "ring-foreground/20 shadow-lg ring-2",
      )}
    >
      <div className="flex items-start justify-between gap-1">
        <Link
          href={`/prospects/${card.id}`}
          className="min-w-0 truncate text-base font-medium hover:underline"
          title={`${formatFolio(card.folio)} · ${card.fullName}${card.assignedUserName ? ` · ${card.assignedUserName}` : " · Sin asignar"}`}
          draggable={false}
        >
          {card.fullName}
        </Link>
        {touch ? null : menu}
      </div>
      <div className="text-muted-foreground flex items-baseline gap-2">
        <span className="min-w-0 truncate">{card.primaryProductName ?? "Sin moto"}</span>
        <span className="ms-auto shrink-0 tabular-nums" title={formatDaysInStage(card.daysInStage)}>
          {card.daysInStage === 0 ? "hoy" : `${card.daysInStage} d`}
          <span className="sr-only"> en etapa</span>
        </span>
      </div>
      <div className="flex min-h-6 items-center gap-2">
        <TemperatureBadge temperature={card.temperature} size="sm" />
        {overdue ? (
          <span className="text-destructive truncate" title={formatDateTime(card.nextFollowUpAt)}>
            vencido {formatRelative(card.nextFollowUpAt)}
          </span>
        ) : null}
      </div>
      {touch ? (
        <div className="mt-1 flex items-center gap-2">
          {menu}
          {card.phone ? <PhoneActions phone={card.phone} name={card.fullName} /> : null}
        </div>
      ) : null}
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
        canMove && "focus-visible:ring-ring/50 cursor-grab rounded-xl focus-visible:ring-3",
        isDragging && "cursor-grabbing",
      )}
      {...(canMove ? attributes : {})}
      {...(canMove ? listeners : {})}
    >
      <PipelineCardBody {...props} dragging={isDragging} />
    </div>
  );
}
