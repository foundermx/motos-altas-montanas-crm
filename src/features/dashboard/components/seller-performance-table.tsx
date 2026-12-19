"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { useRouter } from "@/components/layout/navigation-progress";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { formatPercent } from "@/lib/utils/format";

import type { SellerPerformanceRow } from "../queries/get-team-performance";
import { sortPerformance, type PerformanceSort } from "../lib/sort-performance";

const COLUMNS: { key: PerformanceSort["key"]; label: string; title: string; short?: string }[] = [
  { key: "open", label: "Activos", title: "Prospectos abiertos hoy" },
  {
    key: "overdue",
    label: "Vencidos",
    short: "Venc.",
    title: "Seguimientos pendientes atrasados hoy",
  },
  {
    key: "onTimeRate",
    label: "A tiempo",
    title:
      "Seguimientos del periodo completados antes de su hora; los vencidos hoy cuentan en contra",
  },
  { key: "sales", label: "Ventas", title: "Convertidos en el periodo" },
  {
    key: "conversionRate",
    label: "Conversión",
    short: "Conv.",
    title: "De los prospectos creados en el periodo, cuántos ya son venta",
  },
];

/** Every seller of the team, sortable; a row opens that seller's prospects. */
export function SellerPerformanceTable({
  rows,
  periodLabel,
}: {
  rows: SellerPerformanceRow[];
  periodLabel: string;
}) {
  const router = useRouter();
  const [sort, setSort] = useState<PerformanceSort>({ key: "overdue", dir: "desc" });

  return (
    <Card data-testid="team-performance">
      <CardHeader>
        <CardTitle>Desempeño del equipo</CardTitle>
        <CardDescription>
          {periodLabel} · activos y vencidos son de hoy. Toca un vendedor para ver sus prospectos.
        </CardDescription>
      </CardHeader>
      <CardContent className="max-sm:px-2">
        {rows.length === 0 ? (
          <p className="text-muted-foreground py-6 text-center">Aún no hay vendedores activos</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="max-sm:px-1">Vendedor</TableHead>
                {COLUMNS.map((c) => {
                  const active = sort.key === c.key;
                  const Arrow = sort.dir === "desc" ? ArrowDown : ArrowUp;
                  return (
                    <TableHead
                      key={c.key}
                      className="p-0 text-right max-sm:text-[0.6875rem]"
                      aria-sort={
                        active ? (sort.dir === "desc" ? "descending" : "ascending") : undefined
                      }
                    >
                      <button
                        type="button"
                        title={c.title}
                        onClick={() =>
                          setSort({
                            key: c.key,
                            dir: active && sort.dir === "desc" ? "asc" : "desc",
                          })
                        }
                        className={cn(
                          "hover:text-foreground inline-flex min-h-11 items-center gap-1 px-0.5 sm:px-5",
                          active && "text-foreground font-semibold",
                        )}
                      >
                        {active ? <Arrow className="size-3.5 max-sm:hidden" aria-hidden /> : null}
                        {c.short ? (
                          <>
                            <span className="sm:hidden">{c.short}</span>
                            <span className="max-sm:hidden">{c.label}</span>
                          </>
                        ) : (
                          c.label
                        )}
                      </button>
                    </TableHead>
                  );
                })}
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortPerformance(rows, sort).map((r) => {
                const href = `/prospects?assignedUserId=${encodeURIComponent(r.userId)}`;
                return (
                  <TableRow
                    key={r.userId}
                    className="cursor-pointer"
                    onClick={() => router.push(href)}
                  >
                    <TableCell className="whitespace-normal max-sm:px-1">
                      <Link
                        href={href}
                        onClick={(e) => e.stopPropagation()}
                        className="font-medium hover:underline"
                      >
                        {r.name}
                      </Link>
                      {r.branchName ? (
                        <span className="text-muted-foreground block text-sm">{r.branchName}</span>
                      ) : null}
                    </TableCell>
                    <Num>{r.open}</Num>
                    <Num className={r.overdue > 0 ? "text-destructive font-medium" : undefined}>
                      {r.overdue}
                    </Num>
                    <Num>{formatPercent(r.onTimeRate, 0)}</Num>
                    <Num>{r.sales}</Num>
                    <Num>{formatPercent(r.conversionRate, 0)}</Num>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function Num({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <TableCell className={cn("text-right tabular-nums max-sm:px-0.5 max-sm:text-sm", className)}>
      {children}
    </TableCell>
  );
}
