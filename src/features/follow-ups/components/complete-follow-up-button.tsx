"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { completeFollowUp } from "../actions/complete-follow-up";
import { FollowUpNoteDialog } from "./follow-up-note-dialog";
import type { FollowUpItemData } from "./follow-up-item";

/** "Completar" with its dialog, wherever a pending follow-up shows up. */
export function CompleteFollowUpButton({
  item,
  variant = "outline",
  iconOnly = false,
}: {
  item: FollowUpItemData;
  variant?: "default" | "outline";
  iconOnly?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <>
      <Button
        variant={variant}
        size={iconOnly ? "icon" : "default"}
        className={iconOnly ? "md:size-9" : "md:h-9 md:px-4 md:text-sm"}
        aria-label={iconOnly ? "Completar" : undefined}
        title={iconOnly ? "Completar" : undefined}
        onClick={() => setOpen(true)}
      >
        <Check />
        {iconOnly ? null : "Completar"}
      </Button>
      {open ? (
        <FollowUpNoteDialog
          onOpenChange={setOpen}
          pending={pending}
          overdue={item.overdueLocked}
          needsType={!item.typeId}
          onConfirm={(notes, typeId) =>
            startTransition(async () => {
              const result = await completeFollowUp({ id: item.id, notes, typeId });
              if (result.status === "error") {
                toast.error(result.error.message);
                return;
              }
              toast.success("Seguimiento completado");
              setOpen(false);
              router.refresh();
            })
          }
        />
      ) : null}
    </>
  );
}
