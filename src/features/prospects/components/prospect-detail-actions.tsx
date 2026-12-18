"use client";

import { ArrowRightLeft, MoreHorizontal, Pencil, Trash2, UserPlus } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { useRouter } from "@/components/layout/navigation-progress";
import { OptionSelect, type SelectOption } from "@/components/shared/option-select";
import { SubmitButton } from "@/components/shared/submit-button";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { PaymentInstrument } from "@/db/schema/prospects";
import { formatDate } from "@/lib/utils/format";

import { assignProspect } from "../actions/assign-prospect";
import { changeProspectStage } from "../actions/change-prospect-stage";
import { DeleteProspectDialog } from "./delete-prospect-dialog";
import { deleteProspect } from "../actions/delete-prospect";
import { transferProspectBranch } from "../actions/transfer-prospect-branch";
import { assigneeLabel, blockedAssigneeWarning } from "../services/assignee-rules";
import { CANCEL_FORBIDDEN_MESSAGE } from "../services/cancel-rules";
import { REOPEN_FORBIDDEN_MESSAGE, stageConversionBlocker } from "../services/convert-rules";
import { NEEDS_CONTACT_MESSAGE } from "../services/stage-history-rules";
import { CancelProspectDialog } from "./cancel-prospect-dialog";
import { ProspectForm, type ProspectFormInitial, type ProspectFormOptions } from "./prospect-form";

type Props = {
  prospect: {
    id: string;
    branchId: string;
    assignedUserId: string | null;
    stageId: string;
    fullName: string;
    /** ISO date from which a manager may delete it (inactivity minimum). */
    deleteAvailableAt: string;
    deletableNow: boolean;
    isConverted: boolean;
    /** At least one interaction with contact (every stage past Nuevo but cancelling needs one). */
    hasContact: boolean;
  };
  initial: ProspectFormInitial;
  options: ProspectFormOptions;
  currentUserId: string;
  capabilities: {
    canEdit: boolean;
    canAssign: boolean;
    canTransfer: boolean;
    canDelete: boolean;
    canReopenConverted: boolean;
    /** Cancel any lead in scope, not only own ones (`prospects:cancel_any`). */
    canCancelAny: boolean;
  };
};

function assigneesFor(options: ProspectFormOptions, branchId: string): SelectOption[] {
  return options.assignees
    .filter((a) => a.tenantWide || a.branchId === branchId)
    .map((a) => ({ value: a.id, label: assigneeLabel(a) }));
}

/** Stage select + assign / transfer / edit / delete actions for the prospect detail header. */
export function ProspectDetailActions({
  prospect,
  initial,
  options,
  currentUserId,
  capabilities,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editOpen, setEditOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  /** Stage picked in the select that cancels the lead: waits for the reason dialog. */
  const [cancelStageId, setCancelStageId] = useState<string | null>(null);
  /** Nuevo picked for a lead that was contacted: waits for the reason dialog (40). */
  const [backToNewStageId, setBackToNewStageId] = useState<string | null>(null);

  function run(
    fn: () => Promise<
      { status: "success"; data: unknown } | { status: "error"; error: { message: string } }
    >,
    successMessage: string,
    after?: () => void,
  ) {
    startTransition(async () => {
      const result = await fn();
      if (result.status === "error") {
        toast.error(result.error.message);
        return;
      }
      toast.success(successMessage);
      if (after) after();
      else router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {capabilities.canEdit ? (
        <OptionSelect
          ariaLabel="Etapa"
          value={prospect.stageId}
          options={options.stages}
          disabled={pending}
          className="w-[180px]"
          onChange={(stageId) => {
            if (!stageId || stageId === prospect.stageId) return;
            // Same rules as `applyStageChange`: a sale needs its down payment, forma de pago and
            // seller, and only managers may undo one.
            const toConverted = options.convertedStageIds.includes(stageId);
            const blocker =
              toConverted && !prospect.isConverted
                ? stageConversionBlocker({
                    hasDownPayment: initial.hasDownPayment ?? false,
                    paymentInstrument: (initial.paymentInstrument ||
                      null) as PaymentInstrument | null,
                    assignedUserId: prospect.assignedUserId,
                  })
                : prospect.isConverted && !toConverted && !capabilities.canReopenConverted
                  ? REOPEN_FORBIDDEN_MESSAGE
                  : // Same rule as `advancesWithoutContact`.
                    !options.newStageIds.includes(stageId) &&
                      !options.cancelStageIds.includes(stageId) &&
                      !prospect.hasContact
                    ? NEEDS_CONTACT_MESSAGE
                    : null;
            if (blocker) {
              toast.error(blocker);
              return;
            }
            const cancels =
              options.cancelStageIds.includes(stageId) &&
              !options.cancelStageIds.includes(prospect.stageId);
            if (cancels) {
              if (prospect.assignedUserId !== currentUserId && !capabilities.canCancelAny) {
                toast.error(CANCEL_FORBIDDEN_MESSAGE);
                return;
              }
              setCancelStageId(stageId);
              return;
            }
            // Same rule as `backToNewNeedsReason`.
            if (
              options.newStageIds.includes(stageId) &&
              !options.newStageIds.includes(prospect.stageId) &&
              prospect.hasContact
            ) {
              setBackToNewStageId(stageId);
              return;
            }
            run(
              () => changeProspectStage({ prospectId: prospect.id, stageId }),
              "Etapa actualizada",
            );
          }}
        />
      ) : null}

      {capabilities.canEdit ? (
        <Button variant="outline" onClick={() => setEditOpen(true)} disabled={pending}>
          <Pencil />
          Editar
        </Button>
      ) : null}

      {capabilities.canAssign || capabilities.canTransfer || capabilities.canDelete ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" aria-label="Más acciones" disabled={pending}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {capabilities.canAssign ? (
              <DropdownMenuItem onSelect={() => setAssignOpen(true)}>
                <UserPlus />
                Asignar vendedor
              </DropdownMenuItem>
            ) : null}
            {capabilities.canTransfer ? (
              <DropdownMenuItem onSelect={() => setTransferOpen(true)}>
                <ArrowRightLeft />
                Transferir sucursal
              </DropdownMenuItem>
            ) : null}
            {capabilities.canDelete ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  disabled={!prospect.deletableNow || prospect.isConverted}
                  onSelect={() => setDeleteOpen(true)}
                  title={
                    prospect.isConverted
                      ? "Una venta cerrada no se puede eliminar"
                      : prospect.deletableNow
                        ? undefined
                        : `Solo tras el periodo mínimo sin actividad (desde ${formatDate(prospect.deleteAvailableAt)})`
                  }
                >
                  <Trash2 />
                  {prospect.isConverted
                    ? "Eliminar (venta cerrada)"
                    : prospect.deletableNow
                      ? "Eliminar"
                      : `Eliminar (desde ${formatDate(prospect.deleteAvailableAt)})`}
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}

      <Sheet open={editOpen} onOpenChange={setEditOpen}>
        <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle>Editar prospecto</SheetTitle>
            <SheetDescription>{prospect.fullName}</SheetDescription>
          </SheetHeader>
          <div className="px-6 pb-6">
            {editOpen ? (
              <ProspectForm
                mode="edit"
                options={options}
                initial={initial}
                currentUserId={currentUserId}
                onDone={() => setEditOpen(false)}
                onCancel={() => setEditOpen(false)}
              />
            ) : null}
          </div>
        </SheetContent>
      </Sheet>

      {assignOpen ? (
        <AssignDialog
          open={assignOpen}
          onOpenChange={setAssignOpen}
          pending={pending}
          current={prospect.assignedUserId ?? ""}
          assignees={assigneesFor(options, prospect.branchId)}
          warningFor={(id) => blockedAssigneeWarning(options.assignees.find((a) => a.id === id))}
          onConfirm={(assignedUserId) =>
            run(
              () => assignProspect({ id: prospect.id, assignedUserId }),
              "Responsable actualizado",
              () => {
                setAssignOpen(false);
                router.refresh();
              },
            )
          }
        />
      ) : null}

      {transferOpen && options.branches ? (
        <TransferDialog
          open={transferOpen}
          onOpenChange={setTransferOpen}
          pending={pending}
          currentBranchId={prospect.branchId}
          branches={options.branches}
          options={options}
          onConfirm={(branchId, assignedUserId) =>
            run(
              () =>
                transferProspectBranch({
                  id: prospect.id,
                  branchId,
                  assignedUserId,
                }),
              "Prospecto transferido",
              () => {
                setTransferOpen(false);
                router.refresh();
              },
            )
          }
        />
      ) : null}

      <CancelProspectDialog
        open={cancelStageId !== null}
        onOpenChange={(open) => {
          if (!open) setCancelStageId(null);
        }}
        prospectName={prospect.fullName}
        stageName={options.stages.find((s) => s.value === cancelStageId)?.label ?? ""}
        pending={pending}
        onConfirm={(lostReason) =>
          run(
            () =>
              changeProspectStage({
                prospectId: prospect.id,
                stageId: cancelStageId ?? "",
                lostReason,
              }),
            "Prospecto cancelado",
            () => {
              setCancelStageId(null);
              router.refresh();
            },
          )
        }
      />

      <CancelProspectDialog
        kind="back_to_new"
        open={backToNewStageId !== null}
        onOpenChange={(open) => {
          if (!open) setBackToNewStageId(null);
        }}
        prospectName={prospect.fullName}
        stageName={options.stages.find((s) => s.value === backToNewStageId)?.label ?? ""}
        pending={pending}
        onConfirm={(note) =>
          run(
            () =>
              changeProspectStage({
                prospectId: prospect.id,
                stageId: backToNewStageId ?? "",
                note,
              }),
            "Etapa actualizada",
            () => {
              setBackToNewStageId(null);
              router.refresh();
            },
          )
        }
      />

      <DeleteProspectDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        prospectName={prospect.fullName}
        pending={pending}
        onConfirm={(note) =>
          run(
            () => deleteProspect({ id: prospect.id, note }),
            "Prospecto eliminado",
            () => {
              router.push("/prospects");
              router.refresh();
            },
          )
        }
      />
    </div>
  );
}

function AssignDialog({
  open,
  onOpenChange,
  pending,
  current,
  assignees,
  warningFor,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  pending: boolean;
  current: string;
  assignees: SelectOption[];
  /** Overdue warning for the picked seller (43), `null` when none. */
  warningFor: (assignedUserId: string) => string | null;
  onConfirm: (assignedUserId: string) => void;
}) {
  const [value, setValue] = useState(current);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Asignar vendedor</DialogTitle>
          <DialogDescription>
            Solo se muestran miembros de la sucursal del prospecto.
          </DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="assign-user">Responsable</FieldLabel>
          <OptionSelect
            id="assign-user"
            value={value}
            onChange={setValue}
            options={assignees}
            placeholder="Selecciona vendedor"
          />
          {value && value !== current && warningFor(value) ? (
            <FieldDescription className="text-foreground font-medium">
              {warningFor(value)}
            </FieldDescription>
          ) : null}
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancelar
          </Button>
          <SubmitButton
            type="button"
            pending={pending}
            disabled={!value}
            onClick={() => onConfirm(value)}
          >
            Guardar
          </SubmitButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TransferDialog({
  open,
  onOpenChange,
  pending,
  currentBranchId,
  branches,
  options,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  pending: boolean;
  currentBranchId: string;
  branches: SelectOption[];
  options: ProspectFormOptions;
  onConfirm: (branchId: string, assignedUserId: string) => void;
}) {
  const [branchId, setBranchId] = useState(currentBranchId);
  const [assignedUserId, setAssignedUserId] = useState("");
  const targets = branches.filter((b) => b.value !== currentBranchId);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Transferir sucursal</DialogTitle>
          <DialogDescription>
            El prospecto pasará a la sucursal elegida con el vendedor que elijas.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <Field>
            <FieldLabel htmlFor="transfer-branch">Nueva sucursal</FieldLabel>
            <OptionSelect
              id="transfer-branch"
              value={branchId === currentBranchId ? "" : branchId}
              onChange={(v) => {
                setBranchId(v);
                setAssignedUserId("");
              }}
              options={targets}
              placeholder="Selecciona sucursal"
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="transfer-user">Responsable en la nueva sucursal</FieldLabel>
            <OptionSelect
              id="transfer-user"
              value={assignedUserId}
              onChange={setAssignedUserId}
              options={
                branchId && branchId !== currentBranchId ? assigneesFor(options, branchId) : []
              }
              placeholder="Selecciona vendedor"
              disabled={!branchId || branchId === currentBranchId}
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancelar
          </Button>
          <SubmitButton
            type="button"
            pending={pending}
            disabled={!branchId || branchId === currentBranchId || !assignedUserId}
            onClick={() => onConfirm(branchId, assignedUserId)}
          >
            Transferir
          </SubmitButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
