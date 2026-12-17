"use client";

import { CalendarClock, Check, MoreHorizontal, Pencil, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { dateTimeLocalToIso, toDateTimeLocalValue } from "@/components/shared/datetime-local";
import { SubmitButton } from "@/components/shared/submit-button";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/actions/action-result";
import { formatDateTime, formatRelative } from "@/lib/utils/format";
import { cn } from "@/lib/utils";

import { cancelFollowUp } from "../actions/cancel-follow-up";
import { completeFollowUp } from "../actions/complete-follow-up";
import { deleteFollowUp } from "../actions/delete-follow-up";
import { updateFollowUp } from "../actions/update-follow-up";
import { MIN_OVERDUE_NOTE_LENGTH } from "../services/follow-up-limits";
import { FollowUpFormDialog, type FollowUpFormContext } from "./follow-up-form-dialog";

export type FollowUpItemData = {
  id: string;
  title: string;
  status: "pending" | "completed" | "cancelled";
  dueAt: Date;
  completedAt: Date | null;
  notes: string | null;
  typeId: string | null;
  typeLabel: string | null;
  assignedUserId: string;
  assignedUserName: string;
  assignedUserImage: string | null;
  /** Overdue flag computed on the server (pending && dueAt < now). */
  isOverdue: boolean;
  canManage: boolean;
  canDelete: boolean;
  /** Seller + overdue, now or before a reschedule: complete with a note, or reschedule with a reason up to `rescheduleMaxDays`. */
  overdueLocked: boolean;
  rescheduleMaxDays: number;
  overdueReschedulesLeft: number;
  /** Present in agenda views (links to the prospect). */
  prospect?: { id: string; name: string; phone: string | null } | null;
};

type Props = {
  item: FollowUpItemData;
  /** Needed for edit; omit when the item cannot be managed. */
  formContext?: FollowUpFormContext | null;
  compact?: boolean;
};

const STATUS_LABEL = {
  pending: "Pendiente",
  completed: "Completado",
  cancelled: "Cancelado",
} as const;

export function FollowUpItem({ item, formContext, compact = false }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editOpen, setEditOpen] = useState(false);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  function run(fn: () => Promise<ActionResult<unknown>>, message: string, close: () => void) {
    startTransition(async () => {
      const result = await fn();
      if (result.status === "error") {
        toast.error(result.error.message);
        return;
      }
      toast.success(message);
      close();
      router.refresh();
    });
  }

  const isPending = item.status === "pending";

  return (
    <li
      className={cn(
        "bg-card @container rounded-2xl border",
        compact ? "px-2.5 py-2 text-sm" : "px-4 py-3",
        !isPending && "opacity-70",
        item.isOverdue &&
          "border-destructive/40 bg-[color-mix(in_oklch,var(--destructive)_6%,var(--card))]",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {!compact ? (
          <span
            className={cn(
              "bg-card hidden size-10 shrink-0 items-center justify-center rounded-full border @sm:flex",
              item.isOverdue ? "text-destructive" : "text-primary",
            )}
            aria-hidden
          >
            <CalendarClock className="size-5" />
          </span>
        ) : null}
        <div className="min-w-0 flex-[1_1_11rem]">
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn("font-medium", item.status === "cancelled" && "line-through")}>
              {item.title}
            </span>
            {item.typeLabel ? <Badge variant="outline">{item.typeLabel}</Badge> : null}
            {!isPending ? <Badge variant="secondary">{STATUS_LABEL[item.status]}</Badge> : null}
          </div>
          {item.prospect ? (
            <Link href={`/prospects/${item.prospect.id}`} className="block hover:underline">
              {item.prospect.name}
              {item.prospect.phone ? (
                <span className="text-muted-foreground"> · {item.prospect.phone}</span>
              ) : null}
            </Link>
          ) : null}
          <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span
              className={cn(
                "inline-flex items-center gap-1",
                item.isOverdue && "text-destructive font-medium",
              )}
            >
              <CalendarClock className="size-4" />
              {item.isOverdue
                ? `Vencido · ${formatRelative(item.dueAt)}`
                : formatDateTime(item.dueAt)}
            </span>
            <span className="inline-flex items-center gap-1">
              <UserAvatar
                name={item.assignedUserName}
                image={item.assignedUserImage}
                className="size-5"
              />
              {item.assignedUserName}
            </span>
            {item.completedAt ? <span>Completado {formatRelative(item.completedAt)}</span> : null}
          </div>
          {item.notes && !compact ? (
            <p className="text-muted-foreground mt-1 text-sm whitespace-pre-wrap">{item.notes}</p>
          ) : null}
        </div>

        {item.canManage ? (
          <div className="ms-auto flex shrink-0 items-center gap-1">
            {isPending ? (
              <Button
                size="icon-sm"
                variant="outline"
                aria-label="Completar"
                title="Completar"
                disabled={pending}
                onClick={() => setCompleteOpen(true)}
              >
                <Check />
              </Button>
            ) : null}
            {item.overdueLocked && item.overdueReschedulesLeft === 0 ? null : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Más acciones"
                    disabled={pending}
                  >
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {isPending ? (
                    <>
                      <DropdownMenuItem onSelect={() => setRescheduleOpen(true)}>
                        <CalendarClock />
                        Reprogramar
                      </DropdownMenuItem>
                      {formContext && !item.overdueLocked ? (
                        <DropdownMenuItem onSelect={() => setEditOpen(true)}>
                          <Pencil />
                          Editar
                        </DropdownMenuItem>
                      ) : null}
                      {!item.overdueLocked ? (
                        <DropdownMenuItem onSelect={() => setCancelOpen(true)}>
                          <X />
                          Cancelar
                        </DropdownMenuItem>
                      ) : null}
                    </>
                  ) : null}
                  {item.canDelete && !item.overdueLocked ? (
                    <>
                      {isPending ? <DropdownMenuSeparator /> : null}
                      <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
                        <Trash2 />
                        Eliminar
                      </DropdownMenuItem>
                    </>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        ) : null}
      </div>

      {formContext ? (
        <FollowUpFormDialog
          context={formContext}
          followUp={{
            id: item.id,
            title: item.title,
            typeId: item.typeId,
            dueAt: item.dueAt,
            assignedUserId: item.assignedUserId,
            notes: item.notes,
          }}
          open={editOpen}
          onOpenChange={setEditOpen}
        />
      ) : null}

      {completeOpen ? (
        <CompleteDialog
          open={completeOpen}
          onOpenChange={setCompleteOpen}
          pending={pending}
          noteRequired={item.overdueLocked}
          onConfirm={(notes) =>
            run(
              () => completeFollowUp({ id: item.id, notes }),
              "Seguimiento completado",
              () => setCompleteOpen(false),
            )
          }
        />
      ) : null}

      {rescheduleOpen ? (
        <RescheduleDialog
          open={rescheduleOpen}
          onOpenChange={setRescheduleOpen}
          pending={pending}
          current={item.dueAt}
          lockedMaxDays={item.overdueLocked ? item.rescheduleMaxDays : null}
          reschedulesLeft={item.overdueReschedulesLeft}
          onConfirm={(dueAt, rescheduleReason) =>
            run(
              () => updateFollowUp({ id: item.id, dueAt, rescheduleReason }),
              "Seguimiento reprogramado",
              () => setRescheduleOpen(false),
            )
          }
        />
      ) : null}

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Cancelar seguimiento"
        description="La tarea quedará marcada como cancelada; puedes programar una nueva cuando quieras."
        confirmLabel="Cancelar seguimiento"
        cancelLabel="Volver"
        destructive
        pending={pending}
        onConfirm={() =>
          run(
            () => cancelFollowUp({ id: item.id }),
            "Seguimiento cancelado",
            () => setCancelOpen(false),
          )
        }
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Eliminar seguimiento"
        description="Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        destructive
        pending={pending}
        onConfirm={() =>
          run(
            () => deleteFollowUp({ id: item.id }),
            "Seguimiento eliminado",
            () => setDeleteOpen(false),
          )
        }
      />
    </li>
  );
}

/** Why the button is still disabled: the note needs a few characters. */
function MinLengthHint({ length, min }: { length: number; min: number }) {
  return (
    <FieldDescription aria-live="polite">
      {length >= min ? "Listo." : `Escribe al menos ${min} caracteres (llevas ${length}).`}
    </FieldDescription>
  );
}

function CompleteDialog({
  open,
  onOpenChange,
  pending,
  noteRequired,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  pending: boolean;
  noteRequired: boolean;
  onConfirm: (notes: string) => void;
}) {
  const [notes, setNotes] = useState("");
  const noteOk = !noteRequired || notes.trim().length >= MIN_OVERDUE_NOTE_LENGTH;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Completar seguimiento</DialogTitle>
          <DialogDescription>
            {noteRequired
              ? "Este seguimiento ya venció: escribe qué pasó. Queda registrado."
              : "Opcionalmente registra cómo fue."}
          </DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="complete-notes" data-required={noteRequired || undefined}>
            {noteRequired ? "Qué pasó" : "Notas"}
          </FieldLabel>
          <Textarea
            id="complete-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          {noteRequired ? (
            <MinLengthHint length={notes.trim().length} min={MIN_OVERDUE_NOTE_LENGTH} />
          ) : null}
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancelar
          </Button>
          <SubmitButton
            type="button"
            pending={pending}
            disabled={!noteOk}
            onClick={() => onConfirm(notes)}
          >
            Completar
          </SubmitButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RescheduleDialog({
  open,
  onOpenChange,
  pending,
  current,
  lockedMaxDays,
  reschedulesLeft,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  pending: boolean;
  current: Date;
  /** Set when the follow-up is locked: asks for a reason and states the limit. */
  lockedMaxDays: number | null;
  reschedulesLeft: number;
  onConfirm: (dueAtIso: string, reason?: string) => void;
}) {
  const [value, setValue] = useState(toDateTimeLocalValue(current));
  /** Past days are greyed out in the picker; the server refuses them as well. */
  const [minDueAt] = useState(() => toDateTimeLocalValue(new Date()));
  const [reason, setReason] = useState("");
  const iso = dateTimeLocalToIso(value);
  const locked = lockedMaxDays !== null;
  const reasonOk = !locked || reason.trim().length >= MIN_OVERDUE_NOTE_LENGTH;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reprogramar</DialogTitle>
          <DialogDescription>
            {locked
              ? `Este seguimiento ya venció: puedes moverlo hasta ${lockedMaxDays === 1 ? "1 día" : `${lockedMaxDays} días`} y con motivo. ${reschedulesLeft === 1 ? "Es la última vez que puedes reprogramarlo" : `Puedes reprogramarlo ${reschedulesLeft} veces más`}. Queda registrado.`
              : "Elige la nueva fecha y hora."}
          </DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="reschedule-due">Fecha y hora</FieldLabel>
          <Input
            id="reschedule-due"
            type="datetime-local"
            min={minDueAt}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </Field>
        {locked ? (
          <Field>
            <FieldLabel htmlFor="reschedule-reason" data-required>
              Motivo
            </FieldLabel>
            <Textarea
              id="reschedule-reason"
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej. el cliente pidió que le llame la próxima semana"
            />
            <MinLengthHint length={reason.trim().length} min={MIN_OVERDUE_NOTE_LENGTH} />
          </Field>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancelar
          </Button>
          <SubmitButton
            type="button"
            pending={pending}
            disabled={!iso || !reasonOk}
            onClick={() => onConfirm(iso, locked ? reason.trim() : undefined)}
          >
            Guardar
          </SubmitButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
