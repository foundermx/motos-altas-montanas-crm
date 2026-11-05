"use client";

import { Search } from "lucide-react";
import Form from "next/form";
import { useEffect, useRef } from "react";

import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";

/** Shortcut into the prospect search (`/prospects?q=`); `/` focuses it from outside a text field. */
export function HeaderSearch() {
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, select")) return;
      if (e.target instanceof HTMLElement && e.target.isContentEditable) return;
      e.preventDefault();
      input.current?.focus();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <Form action="/prospects" role="search" className="relative hidden w-full max-w-md lg:block">
      <Search
        className="text-muted-foreground pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2"
        aria-hidden
      />
      <Input
        ref={input}
        name="q"
        aria-label="Buscar prospectos"
        placeholder="Buscar prospectos"
        autoComplete="off"
        className="h-11 rounded-2xl pr-11 pl-11 text-base md:text-base"
      />
      <Kbd className="absolute top-1/2 right-3 -translate-y-1/2 bg-transparent ring-1 ring-current/25">
        /
      </Kbd>
    </Form>
  );
}
