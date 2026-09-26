"use client";

import { Eye } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { DataTableShell } from "@/components/shared/data-table-shell";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

import { actionLabel, entityHref, entityTypeLabel } from "../action-labels";
import type { ActivityRow } from "../activity-row";
import { ActivityChangesSummary } from "./activity-changes";
import { ActivityDetailDialog } from "./activity-detail-dialog";

type Props = { items: ActivityRow[] };

/** Categorical colors per entity type; tenant, stages and unknown (legacy) types stay neutral. */
const ENTITY_TONES: Record<string, string> = {
  user: "border-blue-500/25 bg-blue-500/10 text-blue-700 dark:text-blue-300",
  prospect: "border-violet-500/25 bg-violet-500/10 text-violet-700 dark:text-violet-300",
  branch: "border-orange-500/25 bg-orange-500/10 text-orange-700 dark:text-orange-300",
  follow_up: "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  interaction: "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  catalog_item: "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  product: "border-cyan-500/25 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300",
};

/** Dense audit table; clicking a row opens the full diff/metadata dialog. */
export function ActivityTable({ items }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = items.find((r) => r.id === selectedId) ?? null;

  return (
    <>
      <DataTableShell>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-40">Fecha</TableHead>
              <TableHead>Usuario</TableHead>
              <TableHead>Acción</TableHead>
              <TableHead>Entidad</TableHead>
              <TableHead>Sucursal</TableHead>
              <TableHead>Cambios</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((row) => {
              const href = entityHref(row.entityType, row.entityId);
              const tone = ENTITY_TONES[row.entityType];
              return (
                <TableRow
                  key={row.id}
                  className="cursor-pointer"
                  onClick={() => setSelectedId(row.id)}
                  data-activity-id={row.id}
                >
                  <TableCell className="text-muted-foreground whitespace-nowrap tabular-nums">
                    {row.createdAtLabel}
                  </TableCell>
                  <TableCell>
                    {row.actor ? (
                      <span className="flex items-center gap-2 whitespace-nowrap">
                        <UserAvatar
                          name={row.actor.name}
                          image={row.actor.image}
                          className="size-6"
                        />
                        <span className="truncate">{row.actor.name}</span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">Sistema</span>
                    )}
                  </TableCell>
                  <TableCell className="min-w-32 whitespace-normal">
                    {actionLabel(row.action)}
                  </TableCell>
                  <TableCell>
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Badge variant="outline" className={cn("shrink-0", tone)}>
                        {entityTypeLabel(row.entityType)}
                      </Badge>
                      {href ? (
                        <Link
                          href={href}
                          onClick={(e) => e.stopPropagation()}
                          className="max-w-40 truncate underline-offset-4 hover:underline"
                        >
                          {row.entityLabel ?? row.entityId}
                        </Link>
                      ) : (
                        <span className="max-w-40 truncate">{row.entityLabel ?? row.entityId}</span>
                      )}
                    </span>
                  </TableCell>
                  <TableCell className="text-muted-foreground whitespace-nowrap">
                    {row.branchName ?? "—"}
                  </TableCell>
                  <TableCell>
                    <ActivityChangesSummary
                      changes={row.changes}
                      chipClassName={cn("max-w-48", tone)}
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Ver detalle"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedId(row.id);
                      }}
                    >
                      <Eye />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </DataTableShell>

      <ActivityDetailDialog row={selected} onOpenChange={(o) => !o && setSelectedId(null)} />
    </>
  );
}
