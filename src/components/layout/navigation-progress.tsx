"use client";

import { usePathname, useRouter as useNextRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/utils";

const START_EVENT = "app:navigation-start";

/** Shows the bar unless `href` leaves the app, is a file/API route, or is the page already shown. */
function startProgress(href: string) {
  const url = new URL(href, location.href);
  if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (url.pathname + url.search === location.pathname + location.search) return;
  window.dispatchEvent(new Event(START_EVENT));
}

type AppRouter = ReturnType<typeof useNextRouter>;

/**
 * Drop-in for `useRouter` from `next/navigation`: `push`/`replace` also start the top bar, so
 * filters, search and pagination give feedback while the server renders the new page.
 */
export function useRouter(): AppRouter {
  const router = useNextRouter();
  return useMemo(
    () => ({
      ...router,
      push: (...args: Parameters<AppRouter["push"]>) => {
        startProgress(args[0]);
        router.push(...args);
      },
      replace: (...args: Parameters<AppRouter["replace"]>) => {
        startProgress(args[0]);
        router.replace(...args);
      },
    }),
    [router],
  );
}

/**
 * Thin top bar shown while a navigation is in flight (link click or `push`/`replace`), until the
 * URL changes, which is when Next commits the new page or its `loading.tsx` skeleton.
 * Must sit inside a `<Suspense>` (it reads the search params).
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const url = `${pathname}?${searchParams.toString()}`;
  const urlRef = useRef(url);
  // URL the navigation started from: the bar is visible while we are still on it.
  const [from, setFrom] = useState<string | null>(null);
  const loading = from === url;

  useEffect(() => {
    urlRef.current = url;
  }, [url]);

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const onStart = () => {
      setFrom(urlRef.current);
      clearTimeout(timeout);
      // ponytail: a cancelled navigation never changes the URL, so the bar gives up after 15s.
      timeout = setTimeout(() => setFrom(null), 15_000);
    };
    // Capture phase: Next's <Link> calls preventDefault() before a bubbling listener would run.
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement)) return;
      if ((a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      startProgress(a.href);
    };
    window.addEventListener(START_EVENT, onStart);
    document.addEventListener("click", onClick, true);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener(START_EVENT, onStart);
      document.removeEventListener("click", onClick, true);
    };
  }, []);

  return (
    <div
      role="progressbar"
      aria-label="Cargando página"
      aria-hidden={!loading}
      className={cn(
        "pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] overflow-hidden transition-opacity",
        // Wait a beat before showing so instant (prefetched) navigations don't flash it.
        loading ? "opacity-100 delay-150 duration-200" : "opacity-0 duration-300",
      )}
    >
      <div
        className={cn(
          "bg-primary h-full w-1/3 rounded-full shadow-[0_0_8px_var(--primary)] motion-reduce:w-full",
          loading && "animate-[nav-progress_1.1s_ease-in-out_infinite] motion-reduce:animate-none",
        )}
      />
    </div>
  );
}
