"use client";

import { Handshake, Users, X } from "lucide-react";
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
import type { ProspectExceptionStatus } from "@/db/schema/prospect-creation-exceptions";
import { formatFolio } from "@/features/prospects/prospect-labels";
import { formatDateTime } from "@/lib/utils/format";

import { decideDuplicateRequest } from "../actions/decide-duplicate-request";

export type DuplicateRequestRow = {
  id: string;
  status: ProspectExceptionStatus;
  sellerName: string;
  branchName: string | null;
  phone: string;
  existingFolio: number;
  existingName: string;
  existingBranchName: string;
  existingSellerName: string | null;
  createdAt: string;
  decidedByName: string | null;
  decidedAt: string | null;
  canDecide: boolean;
};

const STATUS: Record<ProspectExceptionStatus, { label: string; color: string }> = {
  pending: { label: "Pendiente", color: "#f59e0b" },
  approved: { label: "Acuerdo", color: "#22c55e" },
  used: { label: "Registrado", color: "#3b82f6" },
  rejected: { label: "Rechazado", color: "#ef4444" },
};

export function DuplicateRequestsTable({ rows }: { rows: DuplicateRequestRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function decide(id: string, decision: "approve" | "reject") {
    startTransition(async () => {
      const result = await decideDuplicateRequest({ id, decision });
      if (result.status === "error") {
        toast.error(result.error.message);
        return;
      }
      toast.success(decision === "approve" ? "Autorizado: ya puede registrarlo" : "Rechazado");
      router.refresh();
    });
  }

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="Sin clientes repetidos"
        description="Cuando un vendedor intente registrar un cliente que ya atiende otro vendedor, aparecerá aquí."
      />
    );
  }

  return (
    <DataTableShell>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Quiere registrarlo</TableHead>
            <TableHead>Ya lo atiende</TableHead>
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
                    name={r.sellerName}
                    className="size-10 [&_[data-slot=avatar-fallback]]:text-sm"
                  />
                  <div className="flex flex-col">
                    <span className="font-medium">{r.sellerName}</span>
                    <span className="text-muted-foreground text-sm tabular-nums">
                      {r.branchName ?? "—"} · Tel. {r.phone}
                    </span>
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <div className="flex flex-col">
                  <span className="font-medium">
                    {formatFolio(r.existingFolio)} {r.existingName}
                  </span>
                  <span className="text-muted-foreground text-sm">
                    {r.existingBranchName} · {r.existingSellerName ?? "Sin asignar"}
                  </span>
                </div>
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
                      {r.status === "rejected" ? "Rechazó" : "Autorizó"}{" "}
                      <span className="text-foreground">{r.decidedByName}</span>
                    </span>
                    {r.decidedAt ? <span>{formatDateTime(r.decidedAt)}</span> : null}
                  </div>
                ) : null}
              </TableCell>
              <TableCell className="text-right">
                {r.canDecide ? (
                  <div className="flex flex-wrap justify-end gap-1">
                    <Button size="sm" onClick={() => decide(r.id, "approve")} disabled={pending}>
                      <Handshake />
                      Llegamos a un acuerdo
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
                ) : r.status === "pending" ? (
                  <span className="text-muted-foreground text-sm">
                    Lo autoriza el gerente de {r.existingBranchName}
                  </span>
                ) : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </DataTableShell>
  );
}
