import { ChevronDown, MessageCircle } from "lucide-react";
import Link from "next/link";

import { PhoneLink } from "@/components/shared/phone-link";
import { StatusBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { buildWhatsAppLink } from "@/lib/integrations/whatsapp/link";
import { formatDateTime, formatRelative } from "@/lib/utils/format";

import type { BlockedSeller } from "../queries/list-blocked-sellers";

/** Per seller; the rest is one click away in /follow-ups. */
const MAX_SHOWN = 5;

const ACCESS: Record<BlockedSeller["access"], { label: string; color: string }> = {
  blocked: { label: "Bloqueado", color: "var(--destructive)" },
  requested: { label: "Bloqueado · pidió autorización", color: "var(--temp-warm)" },
  authorized: { label: "Autorizado: 1 alta hoy", color: "var(--success)" },
};

/** Who is blocked from registering prospects right now, and the overdue follow-ups behind it. */
export function BlockedSellers({ sellers }: { sellers: BlockedSeller[] }) {
  if (sellers.length === 0) {
    return (
      <p className="text-muted-foreground rounded-2xl border border-dashed p-4 text-center">
        Ningún vendedor está bloqueado: nadie tiene seguimientos vencidos.
      </p>
    );
  }
  return (
    <Card>
      <CardContent>
        <ul className="divide-y">
          {sellers.map((s) => (
            <SellerRow key={s.userId} seller={s} />
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/** Prefilled message; whoever sends it can still change it in WhatsApp. */
function overdueReminderText(name: string, overdue: number): string {
  return `Hola ${name.split(" ")[0]}. Tienes ${overdue === 1 ? "1 seguimiento vencido" : `${overdue} seguimientos vencidos`} en el CRM. Complétalos o reprográmalos para poder registrar prospectos nuevos.`;
}

function SellerRow({ seller: s }: { seller: BlockedSeller }) {
  const shown = s.followUps.slice(0, MAX_SHOWN);
  const wa = s.whatsappPhone
    ? buildWhatsAppLink(s.whatsappPhone, overdueReminderText(s.name, s.overdueCount))
    : null;
  return (
    <li data-testid="blocked-seller" className="py-3 first:pt-0 last:pb-0">
      <Collapsible>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <UserAvatar name={s.name} image={s.image} className="size-9" />
          <span className="font-medium">{s.name}</span>
          <StatusBadge label={ACCESS[s.access].label} color={ACCESS[s.access].color} size="sm" />
          <div className="ms-auto flex items-center justify-between gap-3 max-sm:w-full">
            {wa ? (
              <Button asChild variant="outline" size="sm" className="max-md:h-11">
                <a
                  href={wa}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Escribirle por WhatsApp a ${s.name}`}
                >
                  <MessageCircle />
                  Escribirle por WhatsApp
                </a>
              </Button>
            ) : (
              <span className="text-muted-foreground text-sm">Sin WhatsApp registrado</span>
            )}
            <CollapsibleTrigger className="group text-destructive inline-flex min-h-11 items-center gap-1 font-medium hover:underline">
              Ver {s.overdueCount === 1 ? "1 vencido" : `${s.overdueCount} vencidos`}
              <ChevronDown
                className="size-4 transition-transform group-data-[state=open]:rotate-180"
                aria-hidden
              />
            </CollapsibleTrigger>
          </div>
        </div>
        <CollapsibleContent className="flex flex-col gap-2 pt-2 md:ps-12">
          <ul className="divide-y">
            {shown.map((f) => (
              <li key={f.id} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate">
                    {f.title} ·{" "}
                    <Link href={`/prospects/${f.prospectId}`} className="hover:underline">
                      {f.prospectName}
                    </Link>
                  </p>
                  <p className="text-destructive text-sm" title={formatDateTime(f.dueAt)}>
                    Venció {formatRelative(f.dueAt)}
                  </p>
                </div>
                {f.prospectPhone ? (
                  <PhoneLink
                    phone={f.prospectPhone}
                    name={f.prospectName}
                    className="text-muted-foreground text-sm max-sm:[&>a]:hidden"
                  />
                ) : null}
              </li>
            ))}
          </ul>
          {s.hiddenCount > 0 ? (
            <p className="text-muted-foreground text-sm">
              {s.hiddenCount === 1
                ? "1 vencido es de un prospecto de otra sucursal."
                : `${s.hiddenCount} vencidos son de prospectos de otra sucursal.`}
            </p>
          ) : null}
          {s.followUps.length > shown.length ? (
            <Link
              href={`/follow-ups?status=overdue&assignedUserId=${encodeURIComponent(s.userId)}`}
              className="font-medium underline-offset-4 hover:underline"
            >
              Ver los {s.followUps.length} en Seguimientos
            </Link>
          ) : null}
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}
