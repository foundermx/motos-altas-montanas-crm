import { CalendarClock, UsersRound } from "lucide-react";
import Link from "next/link";

import { DataTableShell } from "@/components/shared/data-table-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { PaginationControls } from "@/components/shared/pagination-controls";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate, formatRelative, fullName } from "@/lib/utils/format";
import { cn } from "@/lib/utils";

import { formatFolio } from "../prospect-labels";
import type { ProspectListResult } from "../queries/list-prospects";
import { TemperatureBadge } from "./temperature-badge";

type Props = {
  result: ProspectListResult;
  hasFilters: boolean;
  canCreate: boolean;
};

/** Dense, server-rendered prospect list. Rows link to the detail page. */
export function ProspectTable({ result, hasFilters, canCreate }: Props) {
  const { items, total, page, pageSize } = result;

  if (items.length === 0) {
    return (
      <EmptyState
        icon={UsersRound}
        title={hasFilters ? "Sin resultados" : "Sin prospectos"}
        description={
          hasFilters
            ? "Ningún prospecto coincide con los filtros aplicados."
            : "Registra el primer prospecto para empezar a dar seguimiento."
        }
        action={
          canCreate && !hasFilters ? (
            <Button asChild>
              <Link href="/prospects/new">Nuevo prospecto</Link>
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <DataTableShell>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">Folio</TableHead>
              <TableHead>Nombre</TableHead>
              <TableHead className="hidden md:table-cell">Teléfono</TableHead>
              <TableHead>Temperatura</TableHead>
              <TableHead className="hidden sm:table-cell">Etapa</TableHead>
              <TableHead className="hidden lg:table-cell">Sucursal</TableHead>
              <TableHead className="hidden md:table-cell">Vendedor</TableHead>
              <TableHead className="hidden xl:table-cell">Moto de interés</TableHead>
              <TableHead className="hidden lg:table-cell">Último contacto</TableHead>
              <TableHead className="hidden sm:table-cell">Creado</TableHead>
              <TableHead className="w-10" aria-label="Seguimientos pendientes" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((p) => {
              const overdue = p.hasOverdueFollowUp;
              return (
                <TableRow key={p.id}>
                  <TableCell className="text-muted-foreground font-mono text-xs">
                    {formatFolio(p.folio)}
                  </TableCell>
                  <TableCell className="font-medium">
                    <Link href={`/prospects/${p.id}`} className="hover:underline">
                      {fullName(p.firstName, p.lastName)}
                    </Link>
                    <div className="text-muted-foreground text-xs md:hidden">
                      {p.phone ?? p.email ?? "—"}
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{p.phone ?? "—"}</TableCell>
                  <TableCell>
                    <TemperatureBadge temperature={p.temperature} size="sm" />
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <StatusBadge label={p.stage.name} color={p.stage.color} size="sm" />
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">{p.branchName}</TableCell>
                  <TableCell className="hidden md:table-cell">
                    {p.assignedUserName ?? (
                      <span className="text-muted-foreground">Sin asignar</span>
                    )}
                  </TableCell>
                  <TableCell className="hidden xl:table-cell">
                    {p.primaryProductName ?? "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden lg:table-cell">
                    {formatRelative(p.lastContactAt)}
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden sm:table-cell">
                    {formatDate(p.createdAt)}
                  </TableCell>
                  <TableCell>
                    {p.pendingFollowUpCount > 0 ? (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 text-xs tabular-nums",
                          overdue ? "text-destructive" : "text-muted-foreground",
                        )}
                        title={overdue ? "Seguimiento vencido" : "Seguimientos pendientes"}
                      >
                        <CalendarClock className="size-3.5" />
                        {p.pendingFollowUpCount}
                      </span>
                    ) : null}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </DataTableShell>
      <PaginationControls page={page} pageSize={pageSize} total={total} />
    </div>
  );
}
