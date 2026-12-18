"use client";

import { Check, ShieldCheck, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTableShell } from "@/components/shared/data-table-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { SubmitButton } from "@/components/shared/submit-button";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import type { ProspectExceptionStatus } from "@/db/schema/prospect-creation-exceptions";
import { formatDateTime } from "@/lib/utils/format";

import { decideProspectException } from "../actions/decide-prospect-exception";
import { MIN_EXCEPTION_REASON_LENGTH } from "../schemas/exception-schema";

export type ExceptionRow = {
  id: string;
  status: ProspectExceptionStatus;
  sellerName: string;
  branchName: string | null;
  overdueCount: number;
  reason: string | null;
  createdAt: string;
  decidedByName: string | null;
  decidedAt: string | null;
};

const STATUS: Record<ProspectExceptionStatus, { label: string; color: string }> = {
  pending: { label: "Pendiente", color: "#f59e0b" },
  approved: { label: "Autorizada", color: "#22c55e" },
  rejected: { label: "Rechazada", color: "#ef4444" },
  used: { label: "Utilizada", color: "#64748b" },
};

type Decision = { row: ExceptionRow; decision: "approve" | "reject" };

/** `zoneLabel`: the tenant's time zone in words, for "válida hasta las 23:59 de hoy (…)". */
export function ExceptionsTable({ rows, zoneLabel }: { rows: ExceptionRow[]; zoneLabel: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // Neither decision is one click away: approving confirms, rejecting asks why (48).
  const [deciding, setDeciding] = useState<Decision | null>(null);

  function decide(id: string, decision: "approve" | "reject", reason?: string) {
    startTransition(async () => {
      const result = await decideProspectException(
        decision === "approve" ? { id, decision } : { id, decision, reason },
      );
      if (result.status === "error") {
        toast.error(result.error.fieldErrors?.reason?.[0] ?? result.error.message);
        if (result.error.code !== "VALIDATION") {
          setDeciding(null);
          router.refresh();
        }
        return;
      }
      toast.success(decision === "approve" ? "Alta autorizada" : "Solicitud rechazada");
      setDeciding(null);
      router.refresh();
    });
  }

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={ShieldCheck}
        title="Sin solicitudes"
        description="Cuando un vendedor con seguimientos vencidos necesite registrar un prospecto, su solicitud aparecerá aquí."
      />
    );
  }

  return (
    <DataTableShell>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Vendedor</TableHead>
            <TableHead className="hidden md:table-cell">Sucursal</TableHead>
            <TableHead>Vencidos al pedirla</TableHead>
            <TableHead className="hidden lg:table-cell">Motivo</TableHead>
            <TableHead className="hidden sm:table-cell">Solicitada</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead className="text-right">Acción</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell>
                <div className="flex items-center gap-3">
                  <UserAvatar
                    name={r.sellerName}
                    className="size-10 [&_[data-slot=avatar-fallback]]:text-sm"
                  />
                  <span className="font-medium">{r.sellerName}</span>
                </div>
              </TableCell>
              <TableCell className="hidden md:table-cell">{r.branchName ?? "—"}</TableCell>
              <TableCell className="text-lg font-bold tabular-nums">{r.overdueCount}</TableCell>
              <TableCell className="text-muted-foreground hidden max-w-xs truncate lg:table-cell">
                {r.reason ?? "—"}
              </TableCell>
              <TableCell className="text-muted-foreground hidden sm:table-cell">
                {formatDateTime(r.createdAt)}
              </TableCell>
              <TableCell>
                <StatusBadge
                  label={STATUS[r.status].label}
                  color={STATUS[r.status].color}
                  size="sm"
                />
                {r.decidedByName ? (
                  <div className="text-muted-foreground mt-0.5 text-sm">por {r.decidedByName}</div>
                ) : null}
              </TableCell>
              <TableCell className="text-right">
                {r.status === "pending" ? (
                  <div className="flex justify-end gap-1">
                    <Button
                      size="sm"
                      onClick={() => setDeciding({ row: r, decision: "approve" })}
                      disabled={pending}
                    >
                      <Check />
                      Autorizar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setDeciding({ row: r, decision: "reject" })}
                      disabled={pending}
                    >
                      <X />
                      Rechazar
                    </Button>
                  </div>
                ) : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <ConfirmDialog
        open={deciding?.decision === "approve"}
        onOpenChange={(open) => {
          if (!open) setDeciding(null);
        }}
        title={`¿Autorizar a ${deciding?.row.sellerName ?? ""}?`}
        description={`Podrá registrar 1 alta, válida hasta las 23:59 de hoy (${zoneLabel}).`}
        confirmLabel="Autorizar"
        pending={pending}
        onConfirm={() => deciding && decide(deciding.row.id, "approve")}
      />
      <Dialog
        open={deciding?.decision === "reject"}
        onOpenChange={(open) => {
          if (!open) setDeciding(null);
        }}
      >
        <DialogContent>
          {deciding?.decision === "reject" ? (
            <RejectForm
              sellerName={deciding.row.sellerName}
              pending={pending}
              onConfirm={(reason) => decide(deciding.row.id, "reject", reason)}
              onCancel={() => setDeciding(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </DataTableShell>
  );
}

/** The rejection reason is required: the seller reads it in their notice, and it stays in Actividad. */
function RejectForm({
  sellerName,
  pending,
  onConfirm,
  onCancel,
}: {
  sellerName: string;
  pending: boolean;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const tooShort = reason.trim().length < MIN_EXCEPTION_REASON_LENGTH;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (!tooShort) onConfirm(reason.trim());
      }}
      className="flex flex-col gap-4"
      noValidate
    >
      <DialogHeader>
        <DialogTitle>Rechazar la solicitud de {sellerName}</DialogTitle>
        <DialogDescription>
          {sellerName} recibirá el aviso con este motivo; también queda en Actividad.
        </DialogDescription>
      </DialogHeader>
      <Field data-invalid={touched && tooShort}>
        <FieldLabel htmlFor="reject-reason">Motivo del rechazo</FieldLabel>
        <Textarea
          id="reject-reason"
          rows={3}
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Ej. primero completa los seguimientos vencidos de ayer"
          aria-invalid={touched && tooShort}
          autoFocus
        />
        <FieldDescription>Mínimo {MIN_EXCEPTION_REASON_LENGTH} caracteres.</FieldDescription>
        {touched && tooShort ? (
          <FieldError>
            Escribe por qué la rechazas (al menos {MIN_EXCEPTION_REASON_LENGTH} caracteres)
          </FieldError>
        ) : null}
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          Volver
        </Button>
        <SubmitButton pending={pending} variant="destructive">
          Rechazar
        </SubmitButton>
      </DialogFooter>
    </form>
  );
}
