"use client";

import { Search, X } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";

import { useRouter } from "@/components/layout/navigation-progress";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

type Props = {
  param?: string;
  placeholder?: string;
  className?: string;
  debounceMs?: number;
};

/** Debounced text search that writes to the URL so filtering stays server-side ("real-time" UX). */
export function SearchInput({
  param = "q",
  placeholder = "Buscar…",
  className,
  debounceMs = 300,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const current = searchParams.get(param) ?? "";
  const [value, setValue] = useState(current);
  const [syncedFrom, setSyncedFrom] = useState(current);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep local text in sync when the URL changes externally (back/forward, filter reset).
  if (current !== syncedFrom) {
    setSyncedFrom(current);
    setValue(current);
  }

  function commit(next: string) {
    const sp = new URLSearchParams(searchParams.toString());
    if (next.trim()) sp.set(param, next.trim());
    else sp.delete(param);
    sp.delete("page");
    const q = sp.toString();
    router.replace(q ? `${pathname}?${q}` : pathname);
  }

  function onChange(next: string) {
    setValue(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => commit(next), debounceMs);
  }

  return (
    <div className={`relative ${className ?? ""}`}>
      <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="pr-11 pl-11"
        aria-label={placeholder}
      />
      {value ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="absolute top-1/2 right-1.5 -translate-y-1/2"
          onClick={() => {
            setValue("");
            commit("");
          }}
          aria-label="Limpiar búsqueda"
        >
          <X />
        </Button>
      ) : null}
    </div>
  );
}
