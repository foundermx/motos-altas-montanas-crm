import { UserRoundPlus } from "lucide-react";
import Link from "next/link";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { formatRelative } from "@/lib/utils/format";

import type { RecentProspect } from "../queries/get-recent-prospects";

/**
 * Newest prospects in scope. The branch only shows for actors who can see more than one branch,
 * and the seller only when the actor is not the sole assignee.
 */
export function RecentProspects({
  items,
  showBranch,
  showSeller,
}: {
  items: RecentProspect[];
  showBranch: boolean;
  showSeller: boolean;
}) {
  return (
    <Card className="min-w-0" data-testid="recent-prospects">
      <CardHeader className="flex items-start justify-between gap-2">
        <div>
          <CardTitle>Prospectos recientes</CardTitle>
          <CardDescription>Los últimos registrados, con su último contacto</CardDescription>
        </div>
        <Link href="/prospects" className="shrink-0 text-lg font-medium underline-offset-4 hover:underline">
          Ver todos
        </Link>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <div className="text-muted-foreground flex h-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-sm">
            <UserRoundPlus className="size-5" aria-hidden />
            Aún no hay prospectos
          </div>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {items.map((p) => (
              <li key={p.id} className="flex items-center gap-3 rounded-2xl border px-4 py-3">
                <UserAvatar
                  name={p.name}
                  className="size-10 [&_[data-slot=avatar-fallback]]:text-sm"
                />
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/prospects/${p.id}`}
                    className="block truncate text-base hover:underline"
                  >
                    {p.name}
                  </Link>
                  <div className="mt-0.5 flex min-w-0 items-center gap-2">
                    <StatusBadge label={p.stageName} color={p.stageColor} size="sm" />
                    <span className="text-muted-foreground truncate text-sm">
                      {[
                        showBranch ? p.branchName : null,
                        showSeller ? (p.sellerName ?? "Sin asignar") : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </div>
                </div>
                <span className="text-muted-foreground shrink-0 text-sm whitespace-nowrap">
                  <span className="sr-only">Último contacto: </span>
                  {p.lastContactAt ? formatRelative(p.lastContactAt) : "—"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
