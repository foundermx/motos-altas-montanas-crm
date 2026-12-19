import { CalendarClock, UsersRound } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { DataTableShell } from "@/components/shared/data-table-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { PaginationControls } from "@/components/shared/pagination-controls";
import { PhoneLink } from "@/components/shared/phone-link";
import { StatusBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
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
  /** Shown in the empty state of an unfiltered list. */
  createAction?: ReactNode;
};

/** Server-rendered prospect list. Rows link to the detail page. */
export function ProspectTable({ result, hasFilters, createAction }: Props) {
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
        action={hasFilters ? undefined : createAction}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <DataTableShell>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Prospecto</TableHead>
              <TableHead>Temperatura</TableHead>
              <TableHead className="hidden sm:table-cell">Etapa</TableHead>
              {/* Needs the room of a desktop window; a tablet (with or without sidebar) gets ~700px. */}
              <TableHead className="hidden @min-[52rem]:table-cell">Vendedor</TableHead>
              <TableHead className="hidden min-[1400px]:table-cell">Moto de interés</TableHead>
              <TableHead className="hidden sm:table-cell">Último contacto</TableHead>
              <TableHead className="w-10" aria-label="Seguimientos pendientes" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((p) => {
              const overdue = p.hasOverdueFollowUp;
              const name = fullName(p.firstName, p.lastName);
              return (
                <TableRow key={p.id}>
                  {/* The only column that wraps: a long name used to push the rest off-screen. */}
                  <TableCell className="whitespace-normal">
                    <div className="flex items-center gap-3">
                      <UserAvatar
                        name={name}
                        className="size-10 @max-sm:hidden [&_[data-slot=avatar-fallback]]:text-sm"
                      />
                      <div className="min-w-0">
                        <Link href={`/prospects/${p.id}`} className="font-medium hover:underline">
                          {name}
                        </Link>
                        <div className="text-muted-foreground text-sm">
                          {formatFolio(p.folio)}
                          {p.phone ? (
                            <>
                              {" · "}
                              <PhoneLink phone={p.phone} name={name} />
                            </>
                          ) : (
                            ` · ${p.email ?? "—"}`
                          )}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <TemperatureBadge temperature={p.temperature} size="sm" />
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <StatusBadge label={p.stage.name} color={p.stage.color} size="sm" />
                  </TableCell>
                  <TableCell className="hidden @min-[52rem]:table-cell">
                    {p.assignedUserName ?? (
                      <span className="text-muted-foreground">Sin asignar</span>
                    )}
                    <div className="text-muted-foreground text-sm">{p.branchName}</div>
                  </TableCell>
                  <TableCell className="hidden min-[1400px]:table-cell">
                    {p.primaryProductName ?? "—"}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    {formatRelative(p.lastContactAt)}
                    <div className="text-muted-foreground text-sm">
                      Creado {formatDate(p.createdAt)}
                    </div>
                  </TableCell>
                  <TableCell>
                    {p.pendingFollowUpCount > 0 ? (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 text-sm tabular-nums",
                          overdue ? "text-destructive" : "text-muted-foreground",
                        )}
                        title={overdue ? "Seguimiento vencido" : "Seguimientos pendientes"}
                      >
                        <CalendarClock className="size-4" />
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
