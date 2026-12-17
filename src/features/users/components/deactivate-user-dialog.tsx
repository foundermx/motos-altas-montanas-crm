"use client";

import { useState } from "react";

import { OptionSelect } from "@/components/shared/option-select";
import { SubmitButton } from "@/components/shared/submit-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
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

export type TransferCandidate = {
  userId: string;
  name: string;
  branchId: string | null;
  /** Tenant-wide roles can receive prospects of any branch. */
  tenantWide: boolean;
};

type Target = {
  userId: string;
  name: string;
  branchId: string | null;
  assignedProspectCount: number;
  pendingFollowUpCount: number;
};

type Props = {
  target: Target | null;
  candidates: TransferCandidate[];
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (transferToUserId: string | null) => void;
};

/**
 * Deactivation ("baja"): warns how many live leads and pending follow-ups the member has and
 * makes the authorizer hand them to another active member first. Their history is always kept.
 */
export function DeactivateUserDialog({
  target,
  candidates,
  pending,
  onOpenChange,
  onConfirm,
}: Props) {
  return (
    <Dialog open={target !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        {target ? (
          <DeactivateForm
            target={target}
            candidates={candidates}
            pending={pending}
            onCancel={() => onOpenChange(false)}
            onConfirm={onConfirm}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function DeactivateForm({
  target,
  candidates,
  pending,
  onCancel,
  onConfirm,
}: Omit<Props, "target" | "onOpenChange"> & { target: Target; onCancel: () => void }) {
  const [transferTo, setTransferTo] = useState("");
  const hasWork = target.assignedProspectCount > 0 || target.pendingFollowUpCount > 0;
  const options = candidates
    .filter(
      (c) =>
        c.userId !== target.userId &&
        (c.tenantWide || !target.branchId || c.branchId === target.branchId),
    )
    .map((c) => ({ value: c.userId, label: c.name }));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onConfirm(transferTo || null);
      }}
      className="flex flex-col gap-4"
    >
      <DialogHeader>
        <DialogTitle>Dar de baja a {target.name}</DialogTitle>
        <DialogDescription>
          Pierde el acceso de inmediato (se cierran sus sesiones). Su historial y sus prospectos se
          conservan.
        </DialogDescription>
      </DialogHeader>
      {hasWork ? (
        <Alert>
          <AlertDescription>
            Tiene <strong>{target.assignedProspectCount}</strong> prospecto(s) activo(s) y{" "}
            <strong>{target.pendingFollowUpCount}</strong> seguimiento(s) pendiente(s).
          </AlertDescription>
        </Alert>
      ) : (
        <p className="text-muted-foreground text-sm">
          No tiene prospectos ni pendientes asignados.
        </p>
      )}
      {hasWork ? (
        <Field>
          <FieldLabel htmlFor="transfer-to">Transferir a</FieldLabel>
          <OptionSelect
            id="transfer-to"
            value={transferTo}
            onChange={setTransferTo}
            options={options}
            placeholder="Elige a quién"
          />
          <FieldDescription>
            Solo usuarios activos de su sucursal o supervisores/administradores.
          </FieldDescription>
        </Field>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          Cancelar
        </Button>
        <SubmitButton pending={pending} variant="destructive" disabled={hasWork && !transferTo}>
          {transferTo ? "Transferir y dar de baja" : "Dar de baja"}
        </SubmitButton>
      </DialogFooter>
    </form>
  );
}
