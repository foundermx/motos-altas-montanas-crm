"use client";

import { UserPlus, UsersRound } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { DataTableShell } from "@/components/shared/data-table-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { PaginationControls } from "@/components/shared/pagination-controls";
import { PhoneActions } from "@/components/shared/phone-link";
import { SortableHead } from "@/components/shared/sortable-head";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { formatDateTime, formatDayTime, formatRelative, fullName } from "@/lib/utils/format";
import { formatPhone, telHref } from "@/lib/utils/phone";

import { formatFolio } from "../prospect-labels";
import type { AssigneeOption } from "../queries/get-assignee-options";
import type { ProspectListItem, ProspectListResult } from "../queries/list-prospects";
import type { ProspectFilters } from "../schemas/prospect-filters-schema";
import { AssignDialog } from "./assign-dialog";
import { TemperatureBadge } from "./temperature-badge";

type Props = {
  result: ProspectListResult;
  sort: Pick<ProspectFilters, "sort" | "dir">;
  hasFilters: boolean;
  /** Shown in the empty state of an unfiltered list. */
  createAction?: ReactNode;
  /** Replaces the empty state of an unfiltered list. */
  empty?: { title: string; description: string };
  /** Off for a seller: every row is theirs. */
  showSeller: boolean;
  /** Only when the actor sees more than one branch. */
  showBranch: boolean;
  /** Set when the actor may assign: row selection, "Asignar" and "Reasignar a…". */
  assignees: AssigneeOption[] | null;
};

const nameOf = (p: ProspectListItem) => fullName(p.firstName, p.lastName);

/** Compact sortable table on desktop, tappable rows on phones. Rows link to the detail page. */
export function ProspectTable({
  result,
  sort,
  hasFilters,
  createAction,
  empty,
  showSeller,
  showBranch,
  assignees,
}: Props) {
  const { items, total, page, pageSize } = result;
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [assigning, setAssigning] = useState<ProspectListItem[] | null>(null);
  // Only what is on screen counts: changing page or filters never carries hidden rows along.
  const chosen = items.filter((p) => selected.has(p.id));

  if (items.length === 0) {
    return (
      <EmptyState
        icon={UsersRound}
        title={hasFilters ? "Sin resultados" : (empty?.title ?? "Sin prospectos")}
        description={
          hasFilters
            ? "Ningún prospecto coincide con los filtros aplicados."
            : (empty?.description ?? "Registra el primer prospecto para empezar a dar seguimiento.")
        }
        action={hasFilters ? undefined : createAction}
      />
    );
  }

  const seller = (p: ProspectListItem) =>
    p.assignedUserName ??
    (assignees ? (
      <button
        type="button"
        onClick={() => setAssigning([p])}
        className="inline-flex min-h-11 items-center gap-2 md:min-h-0"
      >
        <StatusBadge label="Sin asignar" color="var(--temp-warm)" size="sm" />
        <span className="font-medium underline underline-offset-4">Asignar</span>
      </button>
    ) : (
      <StatusBadge label="Sin asignar" color="var(--temp-warm)" size="sm" />
    ));
  // Seller and checkbox take its room on a laptop; it is in the lead's page.
  const motoCell = showSeller ? "hidden min-[1640px]:table-cell" : "hidden @min-[68rem]:table-cell";
  const head = { field: sort.sort, dir: sort.dir };

  return (
    <div className="flex flex-col gap-4">
      {assignees && chosen.length > 0 ? (
        <div className="bg-popover/85 sticky top-[4.5rem] z-10 hidden items-center gap-3 rounded-2xl border px-4 py-2 backdrop-blur-xl md:flex">
          <span className="font-medium" aria-live="polite">
            {chosen.length === 1 ? "1 seleccionado" : `${chosen.length} seleccionados`}
          </span>
          <Button size="sm" onClick={() => setAssigning(chosen)}>
            <UserPlus />
            Reasignar a…
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            Quitar selección
          </Button>
        </div>
      ) : null}

      <ul className="flex flex-col gap-2 md:hidden">
        {items.map((p) => (
          <li key={p.id} className="bg-card flex items-center gap-3 rounded-2xl border px-4 py-3">
            <div className="min-w-0 flex-1">
              <Link href={`/prospects/${p.id}`} className="font-medium">
                {nameOf(p)}
              </Link>
              <p className="text-muted-foreground truncate text-sm">
                {formatFolio(p.folio)} · {p.primaryProductName ?? "Sin moto"}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <TemperatureBadge temperature={p.temperature} size="sm" />
                <StatusBadge label={p.stage.name} color={p.stage.color} size="sm" />
              </div>
              {p.nextFollowUpAt ? (
                <p className="mt-1 text-sm">
                  <NextFollowUp item={p} />
                </p>
              ) : null}
              {showSeller ? (
                <div className="mt-1 text-sm">
                  {seller(p)}
                  {p.previousSellerName ? (
                    <span className="text-muted-foreground block">
                      Era de {p.previousSellerName}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
            {p.phone ? <PhoneActions phone={p.phone} name={nameOf(p)} /> : null}
          </li>
        ))}
      </ul>

      <DataTableShell className="hidden md:block [&_table]:border-spacing-y-1">
        <Table className="[&_td]:h-[3.25rem] [&_td]:px-1 [&_td]:py-1 [&_td]:text-[0.9375rem] [&_td:first-child]:pl-4 [&_th]:px-1 [&_th:first-child]:pl-4">
          <TableHeader>
            <TableRow>
              {assignees ? (
                <TableHead className="w-10 pr-0">
                  <Checkbox
                    aria-label="Seleccionar todos los de esta página"
                    checked={
                      chosen.length === items.length ? true : chosen.length > 0 && "indeterminate"
                    }
                    onCheckedChange={(v) =>
                      setSelected(v === true ? new Set(items.map((p) => p.id)) : new Set())
                    }
                  />
                </TableHead>
              ) : null}
              <SortableHead field="name" sort={head}>
                Prospecto
              </SortableHead>
              <SortableHead field="nextFollowUpAt" sort={head}>
                Seguimiento
              </SortableHead>
              <SortableHead field="temperature" sort={head}>
                Temperatura
              </SortableHead>
              <SortableHead field="stage" sort={head}>
                Etapa
              </SortableHead>
              {showSeller ? (
                <TableHead className="hidden @min-[52rem]:table-cell">Vendedor</TableHead>
              ) : null}
              <TableHead className={motoCell}>Moto de interés</TableHead>
              <SortableHead
                field="lastContactAt"
                sort={head}
                className="hidden @min-[68rem]:table-cell"
              >
                Último contacto
              </SortableHead>
              <TableHead className="hidden @min-[58rem]:table-cell">Teléfono</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((p) => (
              <TableRow
                key={p.id}
                className="group/row"
                data-state={selected.has(p.id) && "selected"}
              >
                {assignees ? (
                  <TableCell className="pr-0">
                    <Checkbox
                      aria-label={`Seleccionar a ${nameOf(p)}`}
                      checked={selected.has(p.id)}
                      onCheckedChange={(v) => {
                        const next = new Set(selected);
                        if (v === true) next.add(p.id);
                        else next.delete(p.id);
                        setSelected(next);
                      }}
                    />
                  </TableCell>
                ) : null}
                {/* Truncates instead of wrapping, so every row keeps its height. */}
                <TableCell className="max-w-64">
                  <div className="flex items-baseline gap-2">
                    <Link
                      href={`/prospects/${p.id}`}
                      className="truncate font-medium hover:underline"
                      title={nameOf(p)}
                    >
                      {nameOf(p)}
                    </Link>
                    <span className="text-muted-foreground text-sm">{formatFolio(p.folio)}</span>
                  </div>
                </TableCell>
                <TableCell>
                  <NextFollowUp item={p} />
                </TableCell>
                <TableCell>
                  <TemperatureBadge temperature={p.temperature} size="sm" />
                </TableCell>
                <TableCell>
                  <StatusBadge label={p.stage.name} color={p.stage.color} size="sm" />
                </TableCell>
                {showSeller ? (
                  <TableCell className="hidden max-w-44 truncate @min-[52rem]:table-cell">
                    {seller(p)}
                    {p.previousSellerName ? (
                      <span className="text-muted-foreground block truncate text-xs">
                        Era de {p.previousSellerName}
                      </span>
                    ) : null}
                    {showBranch ? (
                      <span className="text-muted-foreground block truncate text-xs">
                        {p.branchName}
                      </span>
                    ) : null}
                  </TableCell>
                ) : null}
                <TableCell className={cn("max-w-44 truncate", motoCell)}>
                  {p.primaryProductName ?? "—"}
                </TableCell>
                <TableCell
                  className="hidden @min-[68rem]:table-cell"
                  title={`Alta ${formatDateTime(p.createdAt)}`}
                >
                  {p.lastContactAt ? formatRelative(p.lastContactAt) : "Sin contacto"}
                </TableCell>
                <TableCell className="hidden @min-[58rem]:table-cell">
                  {p.phone ? (
                    <div className="flex items-center gap-2">
                      <a href={telHref(p.phone)} className="tabular-nums hover:underline">
                        {formatPhone(p.phone)}
                      </a>
                      {/* On hover or keyboard focus; always there on touch screens. */}
                      <PhoneActions
                        phone={p.phone}
                        name={nameOf(p)}
                        className="gap-0.5 opacity-0 transition-opacity group-hover/row:opacity-100 focus-within:opacity-100 md:[&_a]:size-8 [@media(hover:none)]:opacity-100"
                      />
                    </div>
                  ) : (
                    "—"
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </DataTableShell>
      <PaginationControls page={page} pageSize={pageSize} total={total} />

      {assignees && assigning ? (
        <AssignDialog
          leads={assigning.map((p) => ({
            id: p.id,
            name: nameOf(p),
            branchId: p.branchId,
            assignedUserId: p.assignedUserId,
          }))}
          assignees={assignees}
          onClose={() => setAssigning(null)}
          onDone={() => setSelected(new Set())}
        />
      ) : null}
    </div>
  );
}

function NextFollowUp({ item }: { item: ProspectListItem }) {
  if (!item.nextFollowUpAt) return <span className="text-muted-foreground">—</span>;
  return (
    <span
      title={formatDateTime(item.nextFollowUpAt)}
      className={cn("whitespace-nowrap", item.hasOverdueFollowUp && "text-destructive")}
    >
      {item.hasOverdueFollowUp
        ? `Vencido ${formatRelative(item.nextFollowUpAt)}`
        : formatDayTime(item.nextFollowUpAt)}
    </span>
  );
}
