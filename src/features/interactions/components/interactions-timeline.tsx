"use client";

import { MessageSquareDashed, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatRelative } from "@/lib/utils/format";

import { deleteInteraction } from "../actions/delete-interaction";
import { interactionTypeIcon } from "./interaction-type-icon";

export type TimelineItem = {
  id: string;
  typeLabel: string;
  outcomeLabel: string | null;
  outcomeColor: string | null;
  userName: string;
  userImage: string | null;
  occurredAt: Date;
  notes: string | null;
  canDelete: boolean;
};

export function InteractionsTimeline({ items }: { items: TimelineItem[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [deleting, setDeleting] = useState<TimelineItem | null>(null);

  function confirmDelete() {
    if (!deleting) return;
    const target = deleting;
    startTransition(async () => {
      const result = await deleteInteraction({ id: target.id });
      if (result.status === "error") toast.error(result.error.message);
      else {
        toast.success("Interacción eliminada");
        router.refresh();
      }
      setDeleting(null);
    });
  }

  if (items.length === 0) {
    return (
      <EmptyState
        icon={MessageSquareDashed}
        title="Sin interacciones aún"
        description="Registra la primera llamada, mensaje o visita con este prospecto."
        className="py-6"
      />
    );
  }

  return (
    <>
      <ol className="before:bg-border relative flex flex-col gap-0 before:absolute before:top-2 before:bottom-2 before:left-[15px] before:w-px">
        {items.map((it) => {
          const Icon = interactionTypeIcon(it.typeLabel);
          return (
            <li key={it.id} className="group relative flex gap-3 py-2.5 pl-0">
              <span className="bg-background text-muted-foreground ring-border relative z-10 mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full ring-1">
                <Icon className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-sm font-medium">{it.typeLabel}</span>
                  {it.outcomeLabel ? (
                    <StatusBadge label={it.outcomeLabel} color={it.outcomeColor} size="sm" />
                  ) : null}
                  <span
                    className="text-muted-foreground ml-auto text-xs whitespace-nowrap"
                    title={formatDateTime(it.occurredAt)}
                    suppressHydrationWarning
                  >
                    {formatRelative(it.occurredAt)}
                  </span>
                </div>
                <div className="text-muted-foreground mt-1 flex items-center gap-1.5 text-xs">
                  <UserAvatar name={it.userName} image={it.userImage} className="size-5" />
                  <span className="truncate">{it.userName}</span>
                </div>
                {it.notes ? <p className="mt-1.5 text-sm whitespace-pre-line">{it.notes}</p> : null}
              </div>
              {it.canDelete ? (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="text-muted-foreground hover:text-destructive shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                  aria-label="Eliminar interacción"
                  onClick={() => setDeleting(it)}
                >
                  <Trash2 />
                </Button>
              ) : null}
            </li>
          );
        })}
      </ol>
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Eliminar interacción"
        description="Esta acción no se puede deshacer. La eliminación queda registrada en la bitácora."
        confirmLabel="Eliminar"
        destructive
        pending={pending}
        onConfirm={confirmDelete}
      />
    </>
  );
}
