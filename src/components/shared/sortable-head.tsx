"use client";

import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { TableHead } from "@/components/ui/table";
import { cn } from "@/lib/utils";

type Props = {
  /** Value of `?sort=` for this column. */
  field: string;
  /** Sort in effect (the server's default included). */
  sort: { field: string; dir: "asc" | "desc" };
  children: React.ReactNode;
  className?: string;
};

/** Column header that sorts by URL (server-side): click to sort, click again to reverse. */
export function SortableHead({ field, sort, children, className }: Props) {
  const pathname = usePathname();
  const sp = new URLSearchParams(useSearchParams().toString());
  const active = sort.field === field;
  const dir = active && sort.dir === "asc" ? "desc" : "asc";
  sp.set("sort", field);
  sp.set("dir", dir);
  sp.delete("page");
  const Icon = active ? (sort.dir === "asc" ? ArrowUp : ArrowDown) : ChevronsUpDown;
  return (
    <TableHead
      className={className}
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
    >
      <Link
        href={`${pathname}?${sp.toString()}`}
        scroll={false}
        className={cn(
          "hover:text-foreground inline-flex min-h-9 items-center gap-1",
          active && "font-semibold text-(--primary-text)",
        )}
      >
        {children}
        <Icon className={cn("size-3.5", !active && "opacity-40")} aria-hidden />
      </Link>
    </TableHead>
  );
}
