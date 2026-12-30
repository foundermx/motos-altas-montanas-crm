"use client";

import { useTransition } from "react";
import { toast } from "sonner";

import { useRouter } from "@/components/layout/navigation-progress";
import { useDraftField } from "@/hooks/use-draft";
import { OptionSelect } from "@/components/shared/option-select";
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
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";

import { assignProspects } from "../actions/assign-prospect";
import type { AssigneeOption } from "../queries/get-assignee-options";
import { assigneeLabel, blockedAssigneeWarning } from "../services/assignee-rules";

type Props = {
  /** Leads to hand over; only sellers who cover all their branches are offered. */
  leads: { id: string; name: string; branchId: string; assignedUserId: string | null }[];
  assignees: AssigneeOption[];
  /** Same key as the `useDraftOpen` that opens it; none when it can't come back after a refresh. */
  draftKey?: string;
  onClose: () => void;
  onDone?: () => void;
};

/** "Asignar" for one lead, "Reasignar a…" for several. Mount it only while open. */
export function AssignDialog({ leads, assignees, draftKey, onClose, onDone }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const current = leads.length === 1 ? (leads[0]?.assignedUserId ?? "") : "";
  const [value, setValue] = useDraftField(draftKey ?? null, "assignedUserId", current);
  const options = assignees.filter((a) =>
    leads.every((p) => a.tenantWide || a.branchId === p.branchId),
  );
  const warning =
    value && value !== current ? blockedAssigneeWarning(options.find((a) => a.id === value)) : null;

  function save() {
    startTransition(async () => {
      const result = await assignProspects({ ids: leads.map((p) => p.id), assignedUserId: value });
      if (result.status === "error") {
        toast.error(result.error.message);
        return;
      }
      const name = options.find((a) => a.id === value)?.name ?? "";
      toast.success(
        leads.length === 1
          ? `${leads[0]?.name}: ahora es de ${name}`
          : `${result.data.changed} prospectos ahora son de ${name}`,
      );
      onDone?.();
      onClose();
      router.refresh();
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {leads.length === 1 ? "Asignar vendedor" : `Reasignar ${leads.length} prospectos`}
          </DialogTitle>
          <DialogDescription>
            {leads.length === 1
              ? leads[0]?.name
              : "Sus seguimientos pendientes pasan también al nuevo vendedor."}
          </DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="assign-user">Responsable</FieldLabel>
          <OptionSelect
            id="assign-user"
            value={value}
            onChange={setValue}
            options={options.map((a) => ({ value: a.id, label: assigneeLabel(a) }))}
            placeholder="Selecciona vendedor"
            disabled={options.length === 0}
          />
          {options.length === 0 ? (
            <FieldDescription>
              Ningún vendedor cubre las sucursales elegidas: selecciona prospectos de una sola.
            </FieldDescription>
          ) : null}
          {warning ? (
            <FieldDescription className="text-foreground font-medium">{warning}</FieldDescription>
          ) : null}
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancelar
          </Button>
          <SubmitButton
            type="button"
            pending={pending}
            disabled={!value || value === current}
            onClick={save}
          >
            Guardar
          </SubmitButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
