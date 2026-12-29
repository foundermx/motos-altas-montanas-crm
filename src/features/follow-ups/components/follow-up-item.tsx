"use client";

import { CalendarClock, MoreHorizontal, Pencil, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { DateInput } from "@/components/shared/date-input";
import { dateTimeLocalToIso, toDateTimeLocalValue } from "@/components/shared/datetime-local";
import { PhoneLink } from "@/components/shared/phone-link";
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { useDraftField, useDraftOpen } from "@/hooks/use-draft";
import type { ActionResult } from "@/lib/actions/action-result";
import { formatDateTime, formatDay, formatRelative, formatTime } from "@/lib/utils/format";
import { cn } from "@/lib/utils";

import { cancelFollowUp } from "../actions/cancel-follow-up";
import { updateFollowUp } from "../actions/update-follow-up";
import { MIN_OVERDUE_NOTE_LENGTH } from "../services/follow-up-limits";
import { CompleteFollowUpButton } from "./complete-follow-up-button";
import { RemindFollowUpButton } from "./remind-follow-up-button";
import { FollowUpFormDialog, type FollowUpFormContext } from "./follow-up-form-dialog";
import { CancelFollowUpDialog, MinLengthHint } from "./cancel-follow-up-dialog";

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
  /** Someone else's, seen by a manager: "Recordar" takes the place of "Completar". */
  remindOnly: boolean;
  /** Seller + overdue, now or before a reschedule: complete with a note, or reschedule with a reason up to `rescheduleMaxDays`. */
  overdueLocked: boolean;
  rescheduleMaxDays: number;
  overdueReschedulesLeft: number;
  /** Lead's stage, for the outcome's "Mover a…"; `null` when the actor can't see the lead. */
  prospectStageId: string | null;
  /** Present in agenda views (links to the prospect). */
  prospect?: { id: string; name: string; phone: string | null } | null;
};

type Props = {
  item: FollowUpItemData;
  /** Needed for edit; omit when the item cannot be managed. */
  formContext?: FollowUpFormContext | null;
  compact?: boolean;
  /** Off where every item is the reader's own. */
  showAssignee?: boolean;
};

const STATUS_LABEL = {
  pending: "Pendiente",
  completed: "Completado",
  cancelled: "Cancelado",
} as const;

export function FollowUpItem({ item, formContext, compact = false, showAssignee = true }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // Each dialog reopens after a refresh with what was typed in it (hooks/use-draft.tsx).
  const draftKey = (dialog: string) => `follow-up:${item.id}:${dialog}`;
  const [editOpen, setEditOpen] = useDraftOpen(draftKey("edit"));
  const [rescheduleOpen, setRescheduleOpen] = useDraftOpen(draftKey("reschedule"));
  const [cancelOpen, setCancelOpen] = useDraftOpen(draftKey("cancel"));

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
      )}
    >
      <div
        className={cn(
          "flex flex-wrap items-start gap-x-3 gap-y-2",
          !compact && "@lg:items-center @lg:gap-x-4",
        )}
      >
        {/* When, first: the column the eye runs down. Red only means overdue. */}
        <div
          className={cn(
            "shrink-0 leading-tight tabular-nums",
            compact ? "w-full" : "w-14 @lg:w-24",
            item.isOverdue && "text-destructive",
          )}
          title={formatDateTime(item.dueAt)}
        >
          <span className="font-semibold">{formatTime(item.dueAt)}</span>
          {compact ? null : (
            <span className={cn("block text-sm", !item.isOverdue && "text-muted-foreground")}>
              {item.isOverdue ? <span className="sr-only">Vencido </span> : null}
              {formatDay(item.dueAt)}
            </span>
          )}
        </div>
        <div className="min-w-0 flex-[1_1_11rem]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={cn("font-medium", item.status === "cancelled" && "line-through")}>
              {item.title}
            </span>
            {item.typeLabel && !compact ? <Badge variant="outline">{item.typeLabel}</Badge> : null}
            {!isPending ? <Badge variant="secondary">{STATUS_LABEL[item.status]}</Badge> : null}
          </div>
          <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1">
            {item.prospect ? (
              <Link
                href={`/prospects/${item.prospect.id}`}
                className="text-foreground hover:underline"
              >
                {item.prospect.name}
              </Link>
            ) : null}
            {item.prospect?.phone && !compact ? (
              <PhoneLink
                phone={item.prospect.phone}
                name={item.prospect.name}
                className="text-sm"
              />
            ) : null}
            {showAssignee ? (
              <span className="inline-flex items-center gap-1 text-sm">
                <UserAvatar
                  name={item.assignedUserName}
                  image={item.assignedUserImage}
                  className="size-5"
                />
                {item.assignedUserName}
              </span>
            ) : null}
            {item.completedAt ? (
              <span className="text-sm">Completado {formatRelative(item.completedAt)}</span>
            ) : null}
          </div>
          {item.notes && !compact ? (
            <p className="text-muted-foreground mt-1 text-sm whitespace-pre-wrap">{item.notes}</p>
          ) : null}
        </div>

        {item.canManage ? (
          <div className="ms-auto flex shrink-0 items-center gap-1">
            {!isPending ? null : item.remindOnly ? (
              <RemindFollowUpButton id={item.id} name={item.assignedUserName} />
            ) : (
              <CompleteFollowUpButton item={item} iconOnly={compact} />
            )}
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
          draftKey={draftKey("edit")}
        />
      ) : null}

      {rescheduleOpen ? (
        <RescheduleDialog
          open={rescheduleOpen}
          onOpenChange={setRescheduleOpen}
          draftKey={draftKey("reschedule")}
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

      {cancelOpen ? (
        <CancelFollowUpDialog
          onOpenChange={setCancelOpen}
          draftKey={draftKey("cancel")}
          pending={pending}
          onConfirm={(reason) =>
            run(
              () => cancelFollowUp({ id: item.id, reason }),
              "Seguimiento cancelado",
              () => setCancelOpen(false),
            )
          }
        />
      ) : null}
    </li>
  );
}

function RescheduleDialog({
  open,
  onOpenChange,
  draftKey,
  pending,
  current,
  lockedMaxDays,
  reschedulesLeft,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  draftKey: string;
  pending: boolean;
  current: Date;
  /** Set when the follow-up is locked: asks for a reason and states the limit. */
  lockedMaxDays: number | null;
  reschedulesLeft: number;
  onConfirm: (dueAtIso: string, reason?: string) => void;
}) {
  const [value, setValue] = useDraftField(draftKey, "dueAt", toDateTimeLocalValue(current));
  /** Past days are greyed out in the picker; the server refuses them as well. */
  const [minDueAt] = useState(() => toDateTimeLocalValue(new Date()));
  const [reason, setReason] = useDraftField(draftKey, "reason", "");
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
          <DateInput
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
