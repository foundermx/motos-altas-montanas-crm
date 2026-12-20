"use client";

import { Check, Smartphone, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { DataTableShell } from "@/components/shared/data-table-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { PhoneChangeStatus } from "@/db/schema/phone-change-requests";
import { formatDateTime } from "@/lib/utils/format";

import { decidePhoneChange } from "../actions/decide-phone-change";

export type PhoneChangeRow = {
  id: string;
  status: PhoneChangeStatus;
  requesterName: string;
  branchName: string | null;
  previousPhone: string | null;
  requestedPhone: string;
  reason: string | null;
  createdAt: string;
  decidedByName: string | null;
  decidedAt: string | null;
};

const STATUS: Record<PhoneChangeStatus, { label: string; color: string }> = {
  pending: { label: "Pendiente", color: "#f59e0b" },
  approved: { label: "Aprobado", color: "#22c55e" },
  rejected: { label: "Rechazado", color: "#ef4444" },
};

export function PhoneChangesTable({ rows }: { rows: PhoneChangeRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function decide(id: string, decision: "approve" | "reject") {
    startTransition(async () => {
      const result = await decidePhoneChange({ id, decision });
      if (result.status === "error") {
        toast.error(result.error.message);
        return;
      }
      toast.success(decision === "approve" ? "Número actualizado" : "Solicitud rechazada");
      router.refresh();
    });
  }

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={Smartphone}
        title="Sin solicitudes"
        description="Cuando un vendedor pida cambiar su número de WhatsApp, su solicitud aparecerá aquí."
      />
    );
  }

  return (
    <DataTableShell>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Usuario</TableHead>
            <TableHead className="hidden md:table-cell">Sucursal</TableHead>
            <TableHead>WhatsApp</TableHead>
            <TableHead className="hidden 2xl:table-cell">Motivo</TableHead>
            <TableHead className="hidden lg:table-cell">Solicitada</TableHead>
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
                    name={r.requesterName}
                    className="size-10 [&_[data-slot=avatar-fallback]]:text-sm"
                  />
                  <span className="font-medium">{r.requesterName}</span>
                </div>
              </TableCell>
              <TableCell className="hidden md:table-cell">{r.branchName ?? "—"}</TableCell>
              <TableCell>
                <div className="flex flex-col tabular-nums">
                  <span className="font-semibold">{r.requestedPhone}</span>
                  <span className="text-muted-foreground text-sm">
                    Antes: {r.previousPhone ?? "—"}
                  </span>
                </div>
              </TableCell>
              <TableCell className="text-muted-foreground hidden max-w-xs truncate 2xl:table-cell">
                {r.reason ?? "—"}
              </TableCell>
              <TableCell className="text-muted-foreground hidden lg:table-cell">
                {formatDateTime(r.createdAt)}
              </TableCell>
              <TableCell>
                <StatusBadge
                  label={STATUS[r.status].label}
                  color={STATUS[r.status].color}
                  size="sm"
                />
                {r.decidedByName ? (
                  <div className="text-muted-foreground mt-1 flex flex-col text-sm">
                    <span>
                      {r.status === "rejected" ? "Rechazado por" : "Aprobado por"}{" "}
                      <span className="text-foreground">{r.decidedByName}</span>
                    </span>
                    {r.decidedAt ? <span>{formatDateTime(r.decidedAt)}</span> : null}
                  </div>
                ) : null}
              </TableCell>
              <TableCell className="text-right">
                {r.status === "pending" ? (
                  <div className="flex justify-end gap-1">
                    <Button size="sm" onClick={() => decide(r.id, "approve")} disabled={pending}>
                      <Check />
                      Aprobar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => decide(r.id, "reject")}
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
    </DataTableShell>
  );
}
