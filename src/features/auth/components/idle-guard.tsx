"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { signOut } from "../actions/sign-out";
import { touchSession } from "../actions/touch-session";

const STORAGE_KEY = "crm:last-activity";
const CHECK_EVERY_MS = 10_000;
const PING_EVERY_MS = 60_000;
const WARN_BEFORE_MS = 60_000;
const EVENTS = ["pointerdown", "pointermove", "keydown", "scroll", "touchstart"] as const;

/**
 * Browser half of the inactivity timeout (`lib/auth/session-idle.ts`). Activity in any tab of
 * the app counts (shared through localStorage). Warns one minute before and then signs out.
 */
export function IdleGuard({ idleMinutes }: { idleMinutes: number }) {
  const router = useRouter();
  const lastActivity = useRef(0);
  const lastPing = useRef(0);
  const warned = useRef(false);

  useEffect(() => {
    const idleMs = idleMinutes * 60_000;
    const now = Date.now();
    lastActivity.current = now;
    lastPing.current = now;

    const mark = () => {
      const t = Date.now();
      lastActivity.current = t;
      warned.current = false;
      try {
        localStorage.setItem(STORAGE_KEY, String(t));
      } catch {
        // storage unavailable: per-tab tracking still works
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        lastActivity.current = Math.max(lastActivity.current, Number(e.newValue));
        warned.current = false;
      }
    };

    const timer = window.setInterval(() => {
      const t = Date.now();
      const idleFor = t - lastActivity.current;
      if (idleFor >= idleMs) {
        window.clearInterval(timer);
        void signOut().catch(() => router.replace("/login"));
        return;
      }
      if (!warned.current && idleFor >= idleMs - WARN_BEFORE_MS) {
        warned.current = true;
        toast.warning("Tu sesión se cerrará en 1 minuto por inactividad", {
          action: { label: "Seguir conectado", onClick: mark },
        });
      }
      // Keep the server session alive while the user works without navigating.
      if (lastActivity.current > lastPing.current && t - lastPing.current >= PING_EVERY_MS) {
        lastPing.current = t;
        void touchSession().then((r) => {
          if (!r.active) router.replace("/login");
        });
      }
    }, CHECK_EVERY_MS);

    for (const e of EVENTS) window.addEventListener(e, mark, { passive: true });
    window.addEventListener("storage", onStorage);
    return () => {
      window.clearInterval(timer);
      for (const e of EVENTS) window.removeEventListener(e, mark);
      window.removeEventListener("storage", onStorage);
    };
  }, [idleMinutes, router]);

  return null;
}
