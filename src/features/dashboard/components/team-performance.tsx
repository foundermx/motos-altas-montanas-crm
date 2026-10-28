import Link from "next/link";

import { DataTableShell } from "@/components/shared/data-table-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatFolio, type TemperatureLabels } from "@/features/prospects/prospect-labels";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/utils/format";

import type {
  CancellationItem,
  SellerPerformanceRow,
  TemperatureTransition,
} from "../queries/get-team-performance";

const RANK = { cold: 0, warm: 1, hot: 2 } as const;

export function SellerPerformanceTable({
  rows,
  periodLabel,
}: {
  rows: SellerPerformanceRow[];
  periodLabel: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Desempeño por vendedor</CardTitle>
        <CardDescription>
          {periodLabel} · activos = leads abiertos hoy · vencidos = seguimientos pendientes
          atrasados hoy
        </CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-muted-foreground py-6 text-center text-sm">
            Sin actividad en el periodo
          </p>
        ) : (
          <DataTableShell>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Vendedor</TableHead>
                  <TableHead className="hidden md:table-cell">Sucursal</TableHead>
                  <TableHead className="text-right">Activos</TableHead>
                  <TableHead className="text-right">Nuevos</TableHead>
                  <TableHead className="text-right">Ventas</TableHead>
                  <TableHead className="text-right">Cancelados</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">
                    Seguimientos hechos
                  </TableHead>
                  <TableHead className="text-right">Vencidos</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.userId}>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell className="text-muted-foreground hidden md:table-cell">
                      {r.branchName ?? "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{r.open}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.created}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.converted}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.cancelled}</TableCell>
                    <TableCell className="hidden text-right tabular-nums sm:table-cell">
                      {r.completedFollowUps}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right tabular-nums",
                        r.overdueFollowUps > 0 && "text-destructive font-medium",
                      )}
                    >
                      {r.overdueFollowUps}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </DataTableShell>
        )}
      </CardContent>
    </Card>
  );
}

/** Temperature moves in the period, upgrades first (e.g. "Frío → Tibio · 12"). */
export function TemperatureTransitionsList({
  data,
  labels,
}: {
  data: TemperatureTransition[];
  labels: TemperatureLabels;
}) {
  return (
    <ul className="flex flex-col gap-2 py-2">
      {[...data]
        .sort(
          (a, b) => RANK[b.to] - RANK[b.from] - (RANK[a.to] - RANK[a.from]) || b.count - a.count,
        )
        .map((t) => {
          const up = RANK[t.to] > RANK[t.from];
          return (
            <li key={`${t.from}-${t.to}`} className="flex items-center justify-between text-sm">
              <span>
                <span style={{ color: labels[t.from].color }}>{labels[t.from].label}</span>
                <span className={cn("mx-1.5", up ? "text-emerald-600" : "text-destructive")}>
                  {up ? "↑" : "↓"}
                </span>
                <span style={{ color: labels[t.to].color }}>{labels[t.to].label}</span>
              </span>
              <span className="font-medium tabular-nums">{t.count}</span>
            </li>
          );
        })}
    </ul>
  );
}

export function CancellationsList({ items }: { items: CancellationItem[] }) {
  return (
    <ul className="flex flex-col divide-y">
      {items.map((c) => (
        <li key={c.id} className="flex flex-col gap-0.5 py-2 text-sm">
          <div className="flex items-baseline justify-between gap-2">
            <Link href={`/prospects/${c.id}`} className="truncate font-medium hover:underline">
              <span className="text-muted-foreground mr-1 font-mono text-xs">
                {formatFolio(c.folio)}
              </span>
              {c.name}
            </Link>
            <span className="text-muted-foreground shrink-0 text-xs">{formatDate(c.lostAt)}</span>
          </div>
          <p className="text-muted-foreground line-clamp-2">{c.reason}</p>
          {c.sellerName ? <span className="text-xs">{c.sellerName}</span> : null}
        </li>
      ))}
    </ul>
  );
}
