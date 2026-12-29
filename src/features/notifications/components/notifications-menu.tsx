"use client";

import { Bell, CheckCheck } from "lucide-react";
import { useState, useTransition } from "react";

import { useRouter } from "@/components/layout/navigation-progress";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ExceptionDecision } from "@/features/prospect-exceptions/components/exception-decision";
import type { ExceptionState } from "@/features/prospect-exceptions/queries/get-exception-states";
import { cn } from "@/lib/utils";
import { formatDateTime, formatRelative } from "@/lib/utils/format";

import { markNotificationsRead } from "../actions/mark-notifications-read";
import type { Grouped } from "../services/group-notices";
import { PushNotices, usePushNotices } from "./push-notices";

export type NotificationMenuItem = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  href: string | null;
  read: boolean;
  createdAt: string;
  /** Authorization request it is about, as it stands now. */
  request: ExceptionState | null;
};

/** Bell with the latest notices: each one opens what it talks about, or is answered right there. */
export function NotificationsMenu({
  items,
  unread,
  pushKey,
  userId,
}: {
  items: Grouped<NotificationMenuItem>[];
  unread: number;
  /** Public VAPID key; null hides the "receive notices here" option. */
  pushKey: string | null;
  userId: string;
}) {
  const router = useRouter();
  const push = usePushNotices(pushKey, userId);
  const [open, setOpen] = useState(false);
  const [unfolded, setUnfolded] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function follow(item: NotificationMenuItem) {
    setOpen(false);
    startTransition(async () => {
      if (!item.read) await markNotificationsRead({ id: item.id });
      if (item.href) router.push(item.href);
      router.refresh();
    });
  }

  function markAll() {
    startTransition(async () => {
      await markNotificationsRead({});
      router.refresh();
    });
  }

  const row = (n: NotificationMenuItem) => (
    <button
      type="button"
      onClick={() => follow(n)}
      className="hover:bg-accent focus-visible:ring-ring flex w-full flex-col items-start gap-0.5 rounded-lg px-3 py-2.5 text-left outline-none focus-visible:ring-2"
    >
      <span className={cn(!n.read && "font-semibold")}>
        {!n.read ? (
          <span
            className="bg-foreground mr-1.5 inline-block size-2 rounded-full"
            aria-label="Sin leer"
          />
        ) : null}
        {n.title}
      </span>
      {n.body ? <span className="text-muted-foreground line-clamp-3 text-sm">{n.body}</span> : null}
      <span className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-2 text-sm">
        <time dateTime={n.createdAt} title={formatDateTime(n.createdAt)}>
          {formatRelative(n.createdAt)}
        </time>
        {n.request ? (
          <StatusBadge
            label={n.request.label}
            color={n.request.color}
            size="sm"
            className="text-foreground"
          />
        ) : null}
      </span>
    </button>
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={unread > 0 ? `Notificaciones (${unread} sin leer)` : "Notificaciones"}
        >
          <Bell />
          {unread > 0 ? (
            <span className="bg-destructive absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-semibold text-white">
              {unread > 99 ? "99+" : unread}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label="Notificaciones"
        className="w-96 max-w-[calc(100vw-1rem)] gap-0 p-1.5"
        // The reject window opens over the panel: using it must not close what it came from.
        onInteractOutside={(e) => {
          if ((e.target as Element | null)?.closest("[role=dialog],[data-sonner-toaster]")) {
            e.preventDefault();
          }
        }}
      >
        <div className="flex min-h-10 items-center justify-between gap-2 border-b px-3 pb-1">
          <h2 className="font-medium">Notificaciones</h2>
          {unread > 0 ? (
            <Button variant="ghost" size="sm" onClick={markAll} disabled={pending}>
              <CheckCheck />
              Marcar leídas
            </Button>
          ) : null}
        </div>
        {items.length === 0 ? (
          <p className="text-muted-foreground px-2 py-6 text-center text-sm">
            No tienes notificaciones.
          </p>
        ) : (
          <ul className="max-h-[min(28rem,70svh)] overflow-y-auto pt-1">
            {items.map((n) => (
              <li key={n.id}>
                {row(n)}
                {n.request?.canDecide ? (
                  <div className="px-3 pb-3">
                    <ExceptionDecision id={n.request.id} sellerName={n.request.sellerName} />
                  </div>
                ) : null}
                {n.similar.length > 0 ? (
                  unfolded === n.id ? (
                    <ul className="ms-3 border-l ps-1">
                      {n.similar.map((s) => (
                        <li key={s.id}>{row(s)}</li>
                      ))}
                    </ul>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setUnfolded(n.id)}
                      className="text-muted-foreground hover:text-foreground min-h-9 px-3 pb-2 text-sm underline underline-offset-4"
                    >
                      {n.similar.length === 1
                        ? "Ver 1 aviso parecido"
                        : `Ver ${n.similar.length} avisos parecidos`}
                    </button>
                  )
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <PushNotices {...push} />
      </PopoverContent>
    </Popover>
  );
}
