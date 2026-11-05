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
  user: "border-blue-200 bg-blue-500/10 text-blue-700 dark:border-blue-500/25 dark:text-blue-300",
  prospect:
    "border-violet-200 bg-violet-500/10 text-violet-700 dark:border-violet-500/25 dark:text-violet-300",
  branch:
    "border-orange-200 bg-orange-500/10 text-orange-700 dark:border-orange-500/25 dark:text-orange-300",
  follow_up:
    "border-emerald-200 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/25 dark:text-emerald-300",
  interaction:
    "border-rose-200 bg-rose-500/10 text-rose-700 dark:border-rose-500/25 dark:text-rose-300",
  catalog_item:
    "border-amber-200 bg-amber-500/10 text-amber-700 dark:border-amber-500/25 dark:text-amber-300",
  product:
    "border-cyan-200 bg-cyan-500/10 text-cyan-700 dark:border-cyan-500/25 dark:text-cyan-300",
};

/** Audit feed; clicking a row opens the full diff/metadata dialog. */
export function ActivityTable({ items }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = items.find((r) => r.id === selectedId) ?? null;

  return (
    <>
      <DataTableShell>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Actividad</TableHead>
              <TableHead>Entidad</TableHead>
              <TableHead>Cambios</TableHead>
              <TableHead>Fecha</TableHead>
              <TableHead className="w-12" aria-label="Acciones" />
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
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <UserAvatar
                        name={row.actor?.name ?? "Sistema"}
                        image={row.actor?.image}
                        className="size-10 [&_[data-slot=avatar-fallback]]:text-sm"
                      />
                      <div className="min-w-0">
                        <div className="truncate font-medium">{row.actor?.name ?? "Sistema"}</div>
                        <div className="text-muted-foreground text-sm whitespace-normal">
                          {actionLabel(row.action)}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="flex min-w-0 items-center gap-2">
                      <Badge variant="outline" className={cn("shrink-0", tone)}>
                        {entityTypeLabel(row.entityType)}
                      </Badge>
                      {href ? (
                        <Link
                          href={href}
                          onClick={(e) => e.stopPropagation()}
                          className="max-w-44 truncate underline-offset-4 hover:underline"
                        >
                          {row.entityLabel ?? row.entityId}
                        </Link>
                      ) : (
                        <span className="max-w-44 truncate">{row.entityLabel ?? row.entityId}</span>
                      )}
                    </span>
                  </TableCell>
                  <TableCell>
                    <ActivityChangesSummary
                      changes={row.changes}
                      chipClassName={cn("max-w-48", tone)}
                    />
                  </TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">
                    {row.createdAtLabel}
                    <div className="text-muted-foreground text-sm">{row.branchName ?? "—"}</div>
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
