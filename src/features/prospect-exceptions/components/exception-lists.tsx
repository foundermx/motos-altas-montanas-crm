import { ShieldCheck } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Card, CardContent } from "@/components/ui/card";
import { formatDateTime, formatDayTime, formatRelative } from "@/lib/utils/format";

import type { ExceptionListItem } from "../queries/list-exceptions";
import { ExceptionDecision } from "./exception-decision";

/** What needs an answer, first thing on the page: who, why, since when, and the two buttons. */
export function PendingExceptions({ items }: { items: ExceptionListItem[] }) {
  if (items.length === 0) {
    return (
      <EmptyState
        icon={ShieldCheck}
        title="No hay solicitudes pendientes"
        description="Cuando un vendedor bloqueado pida registrar un prospecto, la verás aquí."
      />
    );
  }
  return (
    <ul className="grid gap-4 lg:grid-cols-2">
      {items.map((r) => (
        <li key={r.id} data-testid="pending-exception">
          <Card className="h-full">
            <CardContent className="flex h-full flex-col gap-4">
              <div className="flex items-center gap-3">
                <UserAvatar name={r.sellerName} className="size-10" />
                <div className="min-w-0">
                  <p className="text-lg font-medium">{r.sellerName}</p>
                  <p className="text-muted-foreground text-sm">
                    {r.branchName ? `${r.branchName} · ` : ""}
                    {r.overdueCount === 1 ? "1 vencido" : `${r.overdueCount} vencidos`} al pedirla ·{" "}
                    <span title={formatDateTime(r.createdAt)}>{formatRelative(r.createdAt)}</span>
                  </p>
                </div>
              </div>
              <p className="whitespace-pre-wrap">{r.reason ?? "Sin motivo"}</p>
              <div className="mt-auto">
                <ExceptionDecision id={r.id} sellerName={r.sellerName} />
              </div>
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  );
}

/** How a resolved request ended, in one unambiguous line. */
export function exceptionOutcome(r: ExceptionListItem, now: Date): string {
  const by = r.decidedByName ? ` por ${r.decidedByName}` : "";
  if (r.status === "rejected") {
    return `Rechazada${by}${r.rejectionReason ? `: ${r.rejectionReason}` : ""}`;
  }
  if (r.status === "used") {
    return `Aprobada${by} · usada por ${r.sellerName}${r.usedAt ? ` el ${formatDayTime(r.usedAt)}` : ""}`;
  }
  return r.expiresAt && r.expiresAt < now
    ? `Aprobada${by} · venció sin usarse`
    : `Aprobada${by} · vigente hasta las 23:59 de hoy`;
}

/** Resolved requests of the last 30 days. A list, not a table: nothing hides on a phone. */
export function ExceptionHistory({ items, now }: { items: ExceptionListItem[]; now: Date }) {
  if (items.length === 0) {
    return <p className="text-muted-foreground px-5">Sin solicitudes resueltas en 30 días.</p>;
  }
  return (
    <Card>
      <CardContent>
        <ul className="divide-y">
          {items.map((r) => (
            <li key={r.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span className="font-medium">{r.sellerName}</span>
                <span className="text-muted-foreground text-sm">
                  Pedida el {formatDayTime(r.createdAt)}
                </span>
              </div>
              <p className="text-sm">{exceptionOutcome(r, now)}</p>
              {r.reason ? (
                <p className="text-muted-foreground text-sm">Motivo del vendedor: {r.reason}</p>
              ) : null}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
