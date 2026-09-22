import { ArrowRight, UserRoundPlus } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatRelative } from "@/lib/utils/format";

import type { RecentProspect } from "../queries/get-recent-prospects";

/**
 * Newest prospects in scope. The branch column only renders for actors who can see more than
 * one branch, and the seller column only when the actor is not the sole assignee.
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
    <Card size="sm" className="min-w-0" data-testid="recent-prospects">
      <CardHeader className="flex items-start justify-between gap-2">
        <div>
          <CardTitle>Prospectos recientes</CardTitle>
          <CardDescription>Los últimos registrados en tu alcance</CardDescription>
        </div>
        <Button asChild variant="ghost" size="sm" className="shrink-0">
          <Link href="/prospects">
            Ver todos
            <ArrowRight />
          </Link>
        </Button>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <div className="text-muted-foreground flex h-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-sm">
            <UserRoundPlus className="size-5" aria-hidden />
            Aún no hay prospectos
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Etapa</TableHead>
                  {showBranch ? <TableHead>Sucursal</TableHead> : null}
                  {showSeller ? <TableHead>Vendedor</TableHead> : null}
                  <TableHead className="text-right">Último contacto</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">
                      <Link href={`/prospects/${p.id}`} className="hover:underline">
                        {p.name}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <StatusBadge label={p.stageName} color={p.stageColor} size="sm" />
                    </TableCell>
                    {showBranch ? (
                      <TableCell className="text-muted-foreground">{p.branchName}</TableCell>
                    ) : null}
                    {showSeller ? (
                      <TableCell className="text-muted-foreground">
                        {p.sellerName ?? "Sin asignar"}
                      </TableCell>
                    ) : null}
                    <TableCell className="text-muted-foreground text-right whitespace-nowrap">
                      {p.lastContactAt ? formatRelative(p.lastContactAt) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
