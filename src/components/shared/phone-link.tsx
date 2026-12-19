import { MessageCircle, Phone } from "lucide-react";

import { Button } from "@/components/ui/button";
import { buildWhatsAppLink } from "@/lib/integrations/whatsapp/link";
import { cn } from "@/lib/utils";
import { formatPhone, telHref } from "@/lib/utils/phone";

type ActionsProps = {
  phone: string;
  /** Who it reaches: names the buttons for screen readers ("Llamar a Ana Pérez"). */
  name: string;
  className?: string;
};

/** Call and WhatsApp buttons. 44px touch targets on phones, compact next to text on desktop. */
export function PhoneActions({ phone, name, className }: ActionsProps) {
  const wa = buildWhatsAppLink(phone);
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1", className)}>
      <Button asChild variant="outline" size="icon" className="md:size-9">
        <a href={telHref(phone)} aria-label={`Llamar a ${name}`} title="Llamar" draggable={false}>
          <Phone className="size-4" />
        </a>
      </Button>
      {wa ? (
        <Button asChild variant="outline" size="icon" className="md:size-9">
          <a
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`WhatsApp a ${name}`}
            title="WhatsApp"
            draggable={false}
          >
            <MessageCircle className="size-4" />
          </a>
        </Button>
      ) : null}
    </span>
  );
}

/** A phone anywhere in the app: formatted number plus its call and WhatsApp buttons. */
export function PhoneLink({ phone, name, className }: ActionsProps) {
  return (
    <span className={cn("inline-flex max-w-full items-center gap-2", className)}>
      <a
        href={telHref(phone)}
        className="whitespace-nowrap tabular-nums hover:underline"
        draggable={false}
      >
        {formatPhone(phone)}
      </a>
      <PhoneActions phone={phone} name={name} />
    </span>
  );
}
