"use client";

import { Plus } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { ContactForm } from "./contact-form";

type Props = {
  prospectId: string;
  prospectName: string;
  stageId: string;
  /** ISO: start of the prospect's alta day; earlier dates are refused (server too). */
  earliestAt: string;
};

/** "Registrar interacción" button + dialog. Needs a `ContactCatalogProvider` above it. */
export function InteractionFormDialog({ prospectName, ...form }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus data-icon="inline-start" />
        Registrar interacción
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Registrar interacción</DialogTitle>
            <DialogDescription>{prospectName}</DialogDescription>
          </DialogHeader>
          {open ? <ContactForm {...form} onDone={() => setOpen(false)} /> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
