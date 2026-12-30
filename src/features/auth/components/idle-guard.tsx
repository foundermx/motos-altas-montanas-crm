"use client";

import { Clock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { forgetPushDevice } from "@/features/notifications/components/push-notices";

import { signOut } from "../actions/sign-out";
import { touchSession } from "../actions/touch-session";

const STORAGE_KEY = "crm:last-activity";
const CHECK_EVERY_MS = 1_000;
const PING_EVERY_MS = 60_000;
const WARN_BEFORE_MS = 60_000;
const EVENTS = ["pointerdown", "pointermove", "keydown", "scroll", "touchstart"] as const;

/**
 * Browser half of the inactivity timeout (`lib/auth/session-idle.ts`). Activity in any tab of
 * the app counts (shared through localStorage). One minute before the end a modal with a
 * countdown stays on screen until the user answers or the session closes: while it is open,
 * moving the mouse or scrolling no longer counts, only "Seguir conectado" (or activity in another
 * tab) keeps the session.
 */
export function IdleGuard({ idleMinutes }: { idleMinutes: number }) {
  const router = useRouter();
  const lastActivity = useRef(0);
  const lastPing = useRef(0);
  const warning = useRef(false);
  const stayRef = useRef<() => void>(() => {});
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    const idleMs = idleMinutes * 60_000;
    const now = Date.now();
    lastActivity.current = now;
    lastPing.current = now;

    const record = (t: number) => {
      lastActivity.current = t;
      try {
        localStorage.setItem(STORAGE_KEY, String(t));
      } catch {
        // storage unavailable: per-tab tracking still works
      }
    };
    const closeWarning = () => {
      warning.current = false;
      setSecondsLeft(null);
    };
    const ping = (t: number) => {
      lastPing.current = t;
      void touchSession().then((r) => {
        if (!r.active) router.replace("/login?reason=idle");
      });
    };

    // Passive activity (mouse, keys, scroll) only counts while the warning is closed.
    const mark = () => {
      if (!warning.current) record(Date.now());
    };
    // Explicit answer to the warning: counts as activity and refreshes the server session now.
    stayRef.current = () => {
      const t = Date.now();
      record(t);
      closeWarning();
      ping(t);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      const t = Number(e.newValue);
      if (t > lastActivity.current) {
        lastActivity.current = t;
        // Active in another tab: the session is alive, this tab's warning goes away.
        if (warning.current) closeWarning();
      }
    };

    const timer = window.setInterval(() => {
      const t = Date.now();
      const idleFor = t - lastActivity.current;
      if (idleFor >= idleMs) {
        window.clearInterval(timer);
        void signOut({ reason: "idle" }).catch(() => router.replace("/login?reason=idle"));
        return;
      }
      if (idleFor >= idleMs - WARN_BEFORE_MS) {
        warning.current = true;
        setSecondsLeft(Math.ceil((idleMs - idleFor) / 1000));
      }
      // Keep the server session alive while the user works without navigating.
      if (lastActivity.current > lastPing.current && t - lastPing.current >= PING_EVERY_MS) {
        ping(t);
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

  const open = secondsLeft !== null;

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        // Escape is an explicit answer too: whoever pressed it is still here.
        if (!next) stayRef.current();
      }}
    >
      <AlertDialogContent data-testid="idle-warning">
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-primary/15 text-(--primary-text)">
            <Clock />
          </AlertDialogMedia>
          <AlertDialogTitle>¿Sigues ahí?</AlertDialogTitle>
          <AlertDialogDescription>
            Por seguridad, tu sesión se cerrará por inactividad en{" "}
            <span className="text-foreground font-semibold tabular-nums" aria-live="off">
              {formatCountdown(secondsLeft ?? 0)}
            </span>
            . Lo que no hayas guardado se perderá.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction
            variant="outline"
            onClick={(e) => {
              e.preventDefault();
              void forgetPushDevice()
                .then(() => signOut())
                .catch(() => router.replace("/login"));
            }}
          >
            Cerrar sesión
          </AlertDialogAction>
          {/* Radix focuses Cancel on open, so Enter keeps the session. Closing the dialog runs
              `onOpenChange`, which keeps it too. */}
          <AlertDialogCancel variant="default">Seguir conectado</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** 59 → "0:59"; 61 → "1:01". */
function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, totalSeconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
