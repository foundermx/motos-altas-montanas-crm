import { AlarmClock } from "lucide-react";
import Link from "next/link";

import { StatusBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime, formatRelative } from "@/lib/utils/format";

import type { BlockedSeller } from "../queries/list-blocked-sellers";

/** Per seller; the rest is one click away in /follow-ups. */
const MAX_SHOWN = 5;

const ACCESS: Record<BlockedSeller["access"], { label: string; color: string }> = {
  blocked: { label: "Bloqueado", color: "#ef4444" },
  requested: { label: "Bloqueado · pidió autorización", color: "#f59e0b" },
  authorized: { label: "Autorizado: 1 alta hoy", color: "#22c55e" },
};

/** Who is blocked from registering prospects right now, and the overdue follow-ups behind it. */
export function BlockedSellers({ sellers }: { sellers: BlockedSeller[] }) {
  if (sellers.length === 0) {
    return (
      <p className="text-muted-foreground rounded-2xl border border-dashed p-4 text-center">
        Ningún vendedor está bloqueado: nadie tiene seguimientos vencidos.
      </p>
    );
  }
  return (
    <ul className="grid gap-4 lg:grid-cols-2">
      {sellers.map((s) => (
        <li key={s.userId} className="min-w-0">
          <SellerCard seller={s} />
        </li>
      ))}
    </ul>
  );
}

function SellerCard({ seller: s }: { seller: BlockedSeller }) {
  const shown = s.followUps.slice(0, MAX_SHOWN);
  return (
    <Card className="h-full" data-testid="blocked-seller">
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <UserAvatar name={s.name} image={s.image} className="size-10" />
          <div className="min-w-0">
            <CardTitle className="truncate">{s.name}</CardTitle>
            <CardDescription>
              {s.branchName ? `${s.branchName} · ` : ""}
              <span className="text-destructive font-medium">
                {s.overdueCount === 1
                  ? "1 seguimiento vencido"
                  : `${s.overdueCount} seguimientos vencidos`}
              </span>
            </CardDescription>
          </div>
        </div>
        <StatusBadge label={ACCESS[s.access].label} color={ACCESS[s.access].color} size="sm" />
      </CardHeader>
      <CardContent className="flex flex-col gap-2.5">
        {shown.length > 0 ? (
          <ul className="flex flex-col gap-2.5">
            {shown.map((f) => (
              <li key={f.id} className="flex items-start gap-3 rounded-2xl border px-4 py-3">
                <AlarmClock className="text-destructive mt-0.5 size-5 shrink-0" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate">{f.title}</p>
                  <p className="text-muted-foreground truncate text-sm">
                    <Link href={`/prospects/${f.prospectId}`} className="hover:underline">
                      {f.prospectName}
                    </Link>
                  </p>
                  <p
                    className="text-destructive text-sm font-medium"
                    title={formatDateTime(f.dueAt)}
                  >
                    Vencido · {formatRelative(f.dueAt)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        {s.hiddenCount > 0 ? (
          <p className="text-muted-foreground text-sm">
            {s.hiddenCount === 1
              ? "1 vencido es de un prospecto de otra sucursal."
              : `${s.hiddenCount} vencidos son de prospectos de otra sucursal.`}
          </p>
        ) : null}
        {s.followUps.length > shown.length ? (
          <Link
            href={`/follow-ups?status=overdue&assignedUserId=${encodeURIComponent(s.userId)}`}
            className="font-medium underline-offset-4 hover:underline"
          >
            Ver los {s.followUps.length} en Seguimientos
          </Link>
        ) : null}
      </CardContent>
    </Card>
  );
}
