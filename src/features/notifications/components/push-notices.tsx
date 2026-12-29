"use client";

import { BellRing } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { savePushSubscription } from "../actions/save-push-subscription";

type PushState = "hidden" | "ios" | "denied" | "off" | "on";

/** `${userId} ${endpoint}` already linked on the server in this tab. */
const LINKED_KEY = "crm-push-linked";

async function currentPush(publicKey: string | null) {
  if (!publicKey) return { state: "hidden" as const, subscription: null };
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    // Safari on iPhone only offers push to apps added to the home screen.
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
    return { state: ios ? ("ios" as const) : ("hidden" as const), subscription: null };
  }
  if (Notification.permission === "denied") return { state: "denied" as const, subscription: null };
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = (await registration?.pushManager.getSubscription()) ?? null;
  return { state: subscription ? ("on" as const) : ("off" as const), subscription };
}

async function link(subscription: PushSubscription, userId: string) {
  const result = await savePushSubscription(subscription.toJSON());
  if (result.status !== "success") throw new Error(result.error.message);
  sessionStorage.setItem(LINKED_KEY, `${userId} ${subscription.endpoint}`);
}

/**
 * Whether this browser shows the bell's notices as system notifications. On load it re-links the
 * browser to whoever is signed in (once per tab), so a shared computer follows its current user.
 */
export function usePushNotices(publicKey: string | null, userId: string) {
  const [state, setState] = useState<PushState>("hidden");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let alive = true;
    void currentPush(publicKey)
      .then(async ({ state, subscription }) => {
        if (
          subscription &&
          sessionStorage.getItem(LINKED_KEY) !== `${userId} ${subscription.endpoint}`
        ) {
          await link(subscription, userId).catch(() => {}); // retried on the next load
        }
        if (alive) setState(state);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [publicKey, userId]);

  function enable() {
    if (!publicKey) return;
    startTransition(async () => {
      try {
        // Asked first, straight from the click: Safari drops the prompt after other awaits.
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setState(permission === "denied" ? "denied" : "off");
          return;
        }
        await navigator.serviceWorker.register("/sw.js");
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: publicKey,
        });
        await link(subscription, userId);
        setState("on");
        toast.success("Listo: los avisos llegarán a este dispositivo");
      } catch {
        toast.error("No se pudieron activar los avisos en este dispositivo");
      }
    });
  }

  return { state, pending, enable };
}

/** Footer of the bell panel: turn notices on here, or why they can't be. */
export function PushNotices({ state, pending, enable }: ReturnType<typeof usePushNotices>) {
  if (state === "hidden") return null;
  return (
    <div className="text-muted-foreground border-t px-3 pt-2 pb-1 text-sm">
      {state === "off" ? (
        <Button
          variant="outline"
          size="sm"
          className="text-foreground w-full"
          onClick={enable}
          disabled={pending}
        >
          <BellRing />
          Recibir avisos en este dispositivo
        </Button>
      ) : state === "on" ? (
        <p className="flex items-center gap-1.5">
          <BellRing className="size-4" />
          Los avisos llegan a este dispositivo.
        </p>
      ) : state === "denied" ? (
        <p>Los avisos están bloqueados en este navegador. Actívalos en los permisos del sitio.</p>
      ) : (
        <p>
          Para recibir avisos en iPhone, agrega el CRM a tu pantalla de inicio: Compartir → Agregar
          a inicio.
        </p>
      )}
    </div>
  );
}

/** On "Cerrar sesión": this browser stops getting the user's notices (shared computers). */
export async function forgetPushDevice(): Promise<void> {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    await (await registration?.pushManager.getSubscription())?.unsubscribe();
    sessionStorage.removeItem(LINKED_KEY);
  } catch {
    // Signing out must never wait on this.
  }
}
