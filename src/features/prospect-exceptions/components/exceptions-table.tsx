"use client";

import { Check, ShieldCheck, X } from "lucide-react";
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
import { formatDateTime } from "@/lib/utils/format";

import { decideProspectException } from "../actions/decide-prospect-exception";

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

export function ExceptionsTable({ rows }: { rows: ExceptionRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function decide(id: string, decision: "approve" | "reject") {
    startTransition(async () => {
      const result = await decideProspectException({ id, decision });
      if (result.status === "error") {
        toast.error(result.error.message);
        return;
      }
      toast.success(decision === "approve" ? "Alta autorizada" : "Solicitud rechazada");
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
                    <Button size="sm" onClick={() => decide(r.id, "approve")} disabled={pending}>
                      <Check />
                      Autorizar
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
