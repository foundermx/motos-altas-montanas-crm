"use client";

import { Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ContactForm } from "@/features/interactions/components/contact-form";
import { useDraftOpen } from "@/hooks/use-draft";

import type { FollowUpItemData } from "./follow-up-item";

/**
 * "Completar" wherever a pending follow-up shows up: the same form as logging an interaction, with
 * the follow-up's type filled in. Needs a `ContactCatalogProvider` above it.
 */
export function CompleteFollowUpButton({
  item,
  variant = "outline",
  iconOnly = false,
}: {
  item: FollowUpItemData;
  variant?: "default" | "outline";
  iconOnly?: boolean;
}) {
  // ponytail: one button per follow-up on a page; two would both reopen after a refresh.
  const draftKey = `follow-up:${item.id}:complete`;
  const [open, setOpen] = useDraftOpen(draftKey);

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
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Completar seguimiento</DialogTitle>
            <DialogDescription>
              {[item.title, item.prospect?.name].filter(Boolean).join(" · ")}
            </DialogDescription>
          </DialogHeader>
          {open ? (
            <ContactForm
              followUp={{ id: item.id, title: item.title, typeId: item.typeId }}
              stageId={item.prospectStageId}
              draftKey={draftKey}
              onDone={() => setOpen(false)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
