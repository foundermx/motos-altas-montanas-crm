"use client";

import { CalendarPlus, MessageCircle, Phone, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  FollowUpFormDialog,
  type FollowUpFormContext,
} from "@/features/follow-ups/components/follow-up-form-dialog";
import { ContactForm } from "@/features/interactions/components/contact-form";
import { useDraftDialog } from "@/hooks/use-draft";
import { buildWhatsAppLink } from "@/lib/integrations/whatsapp/link";
import { telHref } from "@/lib/utils/phone";

type Props = {
  prospect: { id: string; name: string; phone: string | null; stageId: string };
  /** ISO: start of the prospect's alta day; earlier interactions are refused (server too). */
  earliestAt: string;
  /** `null` on a closed lead: it takes no new follow-ups. */
  followUpContext: FollowUpFormContext | null;
};

/**
 * "Registrar interacción" (the page's only primary button) and "Programar seguimiento": in the
 * header on desktop, in a bar fixed at the bottom on phones together with Llamar and WhatsApp.
 * Needs a `ContactCatalogProvider` above it.
 */
export function LeadActions({ prospect, earliestAt, followUpContext }: Props) {
  // Either dialog reopens after a refresh with what was typed in it (hooks/use-draft.tsx).
  const draftKey = `lead:${prospect.id}`;
  const [open, setOpen] = useDraftDialog<"interaction" | "follow-up">(draftKey);
  const wa = prospect.phone ? buildWhatsAppLink(prospect.phone) : null;
  const barItem = "h-auto min-w-0 flex-1 flex-col gap-1 rounded-xl px-1 py-1.5 text-xs font-medium";

  return (
    <>
      <div className="hidden flex-wrap items-center gap-2 px-5 md:flex">
        <Button onClick={() => setOpen("interaction")}>
          <Plus data-icon="inline-start" />
          Registrar interacción
        </Button>
        {followUpContext ? (
          <Button variant="outline" onClick={() => setOpen("follow-up")}>
            <CalendarPlus data-icon="inline-start" />
            Programar seguimiento
          </Button>
        ) : null}
      </div>

      <div
        role="toolbar"
        aria-label="Acciones del prospecto"
        className="bg-background/80 fixed inset-x-0 bottom-0 z-30 flex gap-1 border-t px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur-xl md:hidden"
      >
        {prospect.phone ? (
          <Button asChild variant="ghost" className={barItem}>
            <a href={telHref(prospect.phone)}>
              <Phone />
              Llamar
            </a>
          </Button>
        ) : null}
        {wa ? (
          <Button asChild variant="ghost" className={barItem}>
            <a href={wa} target="_blank" rel="noopener noreferrer">
              <MessageCircle />
              WhatsApp
            </a>
          </Button>
        ) : null}
        <Button
          className={barItem}
          aria-label="Registrar interacción"
          onClick={() => setOpen("interaction")}
        >
          <Plus />
          Registrar
        </Button>
        {followUpContext ? (
          <Button
            variant="ghost"
            className={barItem}
            aria-label="Programar seguimiento"
            onClick={() => setOpen("follow-up")}
          >
            <CalendarPlus />
            Seguimiento
          </Button>
        ) : null}
      </div>

      <Dialog open={open === "interaction"} onOpenChange={(o) => setOpen(o ? "interaction" : null)}>
        <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Registrar interacción</DialogTitle>
            <DialogDescription>{prospect.name}</DialogDescription>
          </DialogHeader>
          {open === "interaction" ? (
            <ContactForm
              prospectId={prospect.id}
              stageId={prospect.stageId}
              earliestAt={earliestAt}
              draftKey={draftKey}
              onDone={() => setOpen(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
      {followUpContext ? (
        <FollowUpFormDialog
          context={followUpContext}
          open={open === "follow-up"}
          onOpenChange={(o) => setOpen(o ? "follow-up" : null)}
          draftKey={draftKey}
        />
      ) : null}
    </>
  );
}
