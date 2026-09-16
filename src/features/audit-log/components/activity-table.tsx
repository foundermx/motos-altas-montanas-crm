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

import { actionLabel, entityHref, entityTypeLabel } from "../action-labels";
import type { ActivityRow } from "../activity-row";
import { ActivityChangesSummary } from "./activity-changes";
import { ActivityDetailDialog } from "./activity-detail-dialog";

type Props = { items: ActivityRow[] };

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
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((row) => {
              const href = entityHref(row.entityType, row.entityId);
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
                  <TableCell className="whitespace-nowrap">{actionLabel(row.action)}</TableCell>
                  <TableCell>
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Badge variant="outline" className="shrink-0">
                        {entityTypeLabel(row.entityType)}
                      </Badge>
                      {href ? (
                        <Link
                          href={href}
                          onClick={(e) => e.stopPropagation()}
                          className="max-w-56 truncate underline-offset-4 hover:underline"
                        >
                          {row.entityLabel ?? row.entityId}
                        </Link>
                      ) : (
                        <span className="max-w-56 truncate">{row.entityLabel ?? row.entityId}</span>
                      )}
                    </span>
                  </TableCell>
                  <TableCell className="text-muted-foreground whitespace-nowrap">
                    {row.branchName ?? "—"}
                  </TableCell>
                  <TableCell>
                    <ActivityChangesSummary changes={row.changes} />
                  </TableCell>
                  <TableCell>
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
