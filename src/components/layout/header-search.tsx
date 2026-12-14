"use client";

import { Search } from "lucide-react";
import Form from "next/form";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/**
 * Shortcut into the prospect search (`/prospects?q=`); `/` focuses it from outside a text field.
 * From 768px it is a field in the header; on phones an icon opens the same field in a popover.
 */
export function HeaderSearch() {
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);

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
    <>
      <SearchForm className="hidden w-full max-w-md md:block">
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
      </SearchForm>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" className="size-10 md:hidden" aria-label="Buscar">
            <Search />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[min(22rem,calc(100vw-2rem))] p-2">
          <SearchForm onSubmit={() => setOpen(false)}>
            <Input
              name="q"
              aria-label="Buscar prospectos"
              placeholder="Buscar prospectos"
              autoComplete="off"
              autoFocus
              className="h-11 rounded-2xl pl-11 text-base"
            />
          </SearchForm>
        </PopoverContent>
      </Popover>
    </>
  );
}

function SearchForm({
  className,
  onSubmit,
  children,
}: {
  className?: string;
  onSubmit?: () => void;
  children: React.ReactNode;
}) {
  return (
    <Form
      action="/prospects"
      role="search"
      onSubmit={onSubmit}
      className={cn("relative", className)}
    >
      <Search
        className="text-muted-foreground pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2"
        aria-hidden
      />
      {children}
    </Form>
  );
}
