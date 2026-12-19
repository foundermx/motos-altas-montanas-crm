"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";

import { useRouter } from "@/components/layout/navigation-progress";
import { Button } from "@/components/ui/button";
import { pageWindow } from "@/lib/utils/pagination";

type Props = {
  page: number;
  pageSize: number;
  total: number;
  /** Query param name for the page number. */
  param?: string;
  /**
   * Singular/plural noun. Opts into the full footer: "Mostrando 1 a 3 de 3 usuarios" plus
   * numbered page buttons (screens not yet redesigned keep the compact "1–25 de 57 · 1 / 3").
   */
  itemLabel?: [one: string, other: string];
};

/** URL-driven pagination (server-side paging). */
export function PaginationControls({ page, pageSize, total, param = "page", itemLabel }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  function go(next: number) {
    const sp = new URLSearchParams(searchParams.toString());
    if (next <= 1) sp.delete(param);
    else sp.set(param, String(next));
    const q = sp.toString();
    router.push(q ? `${pathname}?${q}` : pathname);
  }

  return (
    <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-base">
      {/* In line with the rows above it, like the page header text (see PageHeader). */}
      <span className="px-5">
        {itemLabel
          ? `Mostrando ${from} a ${to} de ${total} ${itemLabel[total === 1 ? 0 : 1]}`
          : `${from}–${to} de ${total}`}
      </span>
      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="icon-sm"
          disabled={page <= 1}
          onClick={() => go(page - 1)}
          aria-label="Anterior"
        >
          <ChevronLeft />
        </Button>
        {itemLabel ? (
          pageWindow(page, totalPages).map((p, i) =>
            p === "…" ? (
              <span key={`gap-${i}`} className="px-1" aria-hidden>
                …
              </span>
            ) : p === page ? (
              <span
                key={p}
                aria-current="page"
                className="ring-primary/40 flex size-9 items-center justify-center rounded-full bg-(--tint) font-medium tabular-nums ring-1"
              >
                <span className="sr-only">Página </span>
                {p}
              </span>
            ) : (
              <Button
                key={p}
                variant="ghost"
                size="icon-sm"
                className="tabular-nums"
                aria-label={`Página ${p}`}
                onClick={() => go(p)}
              >
                {p}
              </Button>
            ),
          )
        ) : (
          <span className="px-2 tabular-nums">
            {page} / {totalPages}
          </span>
        )}
        <Button
          variant="outline"
          size="icon-sm"
          disabled={page >= totalPages}
          onClick={() => go(page + 1)}
          aria-label="Siguiente"
        >
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}
