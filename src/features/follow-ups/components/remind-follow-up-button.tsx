"use client";

import { BellRing } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { remindFollowUp } from "../actions/remind-follow-up";

/** What a manager gets instead of "Completar" on someone else's follow-up. */
export function RemindFollowUpButton({ id, name }: { id: string; name: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      className="md:h-9 md:px-4 md:text-sm"
      aria-label={`Recordar a ${name}`}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await remindFollowUp({ id });
          if (result.status === "error") toast.error(result.error.message);
          else if (result.data.sent) toast.success(`${name} recibió el recordatorio`);
          else toast.info(`${name} ya recibió hoy este recordatorio`);
        })
      }
    >
      <BellRing />
      Recordar
    </Button>
  );
}
