"use client";

import Link from "next/link";

import { UserAvatar } from "@/components/shared/user-avatar";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { describeActivity, entityHref, readableMetadata, summarizeChanges } from "../action-labels";
import type { ActivityRow } from "../activity-row";

type Props = {
  row: ActivityRow | null;
  onOpenChange: (open: boolean) => void;
};

/** Full detail of one audit entry: who, what, the changes and the readable details (46). */
export function ActivityDetailDialog({ row, onOpenChange }: Props) {
  return (
    <Dialog open={Boolean(row)} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        {row ? <DetailBody row={row} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function DetailBody({ row }: { row: ActivityRow }) {
  const d = describeActivity(row);
  const changes = summarizeChanges(row.changes);
  const href = entityHref(row.entityType, row.entityId);
  const details = readableMetadata(row.metadata);

  return (
    <>
      <DialogHeader>
        <DialogTitle>{d.actionLabel}</DialogTitle>
        <DialogDescription>{d.summary}</DialogDescription>
      </DialogHeader>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        <dt className="text-muted-foreground">Fecha</dt>
        <dd className="tabular-nums">{row.createdAtLabel}</dd>
        <dt className="text-muted-foreground">Usuario</dt>
        <dd className="flex items-center gap-2">
          {row.actor ? (
            <>
              <UserAvatar name={row.actor.name} image={row.actor.image} className="size-5" />
              {row.actor.name}
            </>
          ) : (
            <span className="text-muted-foreground">Sistema</span>
          )}
        </dd>
        <dt className="text-muted-foreground">Entidad</dt>
        <dd className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Badge variant="outline">{d.entityLabel}</Badge>
          {href ? (
            <Link href={href} className="truncate underline-offset-4 hover:underline">
              {row.entityLabel ?? row.entityId}
            </Link>
          ) : (
            <span className="truncate">{row.entityLabel ?? row.entityId}</span>
          )}
        </dd>
        <dt className="text-muted-foreground">Sucursal</dt>
        <dd>{row.branchName ?? <span className="text-muted-foreground">—</span>}</dd>
      </dl>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Cambios</h3>
        {changes.length === 0 ? (
          <p className="text-muted-foreground text-sm">Sin cambios de campos registrados.</p>
        ) : (
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Campo</TableHead>
                  <TableHead>Antes</TableHead>
                  <TableHead>Después</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {changes.map((c) => (
                  <TableRow key={c.field}>
                    <TableCell className="font-medium" title={c.field}>
                      {c.label}
                    </TableCell>
                    <TableCell className="text-muted-foreground break-words whitespace-normal">
                      {c.from}
                    </TableCell>
                    <TableCell className="break-words whitespace-normal">{c.to}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>

      {details.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Detalle</h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            {details.map((d) => (
              <div key={d.label} className="contents">
                <dt className="text-muted-foreground">{d.label}</dt>
                <dd className="break-words whitespace-pre-wrap">{d.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </>
  );
}
