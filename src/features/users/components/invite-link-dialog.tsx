"use client";

import { Copy, MessageCircle } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { buildWhatsAppLink } from "@/lib/integrations/whatsapp/link";

export type InviteShare = {
  name: string;
  url: string;
  phone: string | null;
  /** The same link already went out by email. */
  emailed: boolean;
};

/** The invitation, ready to send. Shown once: only its hash is stored. */
export function InviteLinkDialog({
  invite,
  onClose,
}: {
  invite: InviteShare | null;
  onClose: () => void;
}) {
  if (!invite) return null;
  const text = `Hola ${invite.name}, este es tu acceso al CRM. Crea tu contraseña aquí (vence en 72 horas): ${invite.url}`;
  const wa =
    (invite.phone ? buildWhatsAppLink(invite.phone, text) : null) ??
    `https://wa.me/?text=${encodeURIComponent(text)}`;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Invita a {invite.name}</DialogTitle>
          <DialogDescription>
            {invite.emailed ? "Ya se lo enviamos por correo. También puedes mandarlo tú. " : ""}
            Con este enlace crea su propia contraseña. Sirve una vez y vence en 72 horas.
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <Input readOnly value={invite.url} aria-label="Enlace de invitación" />
          <Button
            variant="outline"
            onClick={() =>
              void navigator.clipboard.writeText(invite.url).then(
                () => toast.success("Enlace copiado"),
                () => toast.error("Copia el enlace a mano"),
              )
            }
          >
            <Copy />
            Copiar
          </Button>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Listo
          </Button>
          <Button asChild>
            <a href={wa} target="_blank" rel="noopener noreferrer">
              <MessageCircle />
              Enviar por WhatsApp
            </a>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
