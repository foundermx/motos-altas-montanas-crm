"use client";

import { Bell, CheckCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/utils/format";

import { markNotificationsRead } from "../actions/mark-notifications-read";

export type NotificationMenuItem = {
  id: string;
  title: string;
  body: string | null;
  href: string | null;
  read: boolean;
  createdAt: string;
};

export function NotificationsMenu({
  items,
  unread,
}: {
  items: NotificationMenuItem[];
  unread: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function open(item: NotificationMenuItem) {
    startTransition(async () => {
      if (!item.read) await markNotificationsRead({ id: item.id });
      if (item.href) router.push(item.href);
      else router.refresh();
    });
  }

  function markAll() {
    startTransition(async () => {
      await markNotificationsRead({});
      router.refresh();
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative size-8"
          aria-label={unread > 0 ? `Notificaciones (${unread} sin leer)` : "Notificaciones"}
        >
          <Bell />
          {unread > 0 ? (
            <span className="bg-destructive absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold text-white">
              {unread > 99 ? "99+" : unread}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <div className="flex items-center justify-between gap-2 pr-1">
          <DropdownMenuLabel>Notificaciones</DropdownMenuLabel>
          {unread > 0 ? (
            <Button variant="ghost" size="sm" onClick={markAll} disabled={pending}>
              <CheckCheck />
              Marcar leídas
            </Button>
          ) : null}
        </div>
        <DropdownMenuSeparator />
        {items.length === 0 ? (
          <p className="text-muted-foreground px-2 py-6 text-center text-sm">
            No tienes notificaciones.
          </p>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            {items.map((n) => (
              <DropdownMenuItem
                key={n.id}
                onSelect={() => open(n)}
                className="flex flex-col items-start gap-0.5"
              >
                <span className={cn("text-sm", !n.read && "font-semibold")}>
                  {!n.read ? (
                    <span className="bg-primary mr-1.5 inline-block size-2 rounded-full" />
                  ) : null}
                  {n.title}
                </span>
                {n.body ? (
                  <span className="text-muted-foreground line-clamp-3 text-xs">{n.body}</span>
                ) : null}
                <span className="text-muted-foreground text-[11px]">
                  {formatDateTime(n.createdAt)}
                </span>
              </DropdownMenuItem>
            ))}
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
