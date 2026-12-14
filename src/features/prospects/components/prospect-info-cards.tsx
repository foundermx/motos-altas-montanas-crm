import { ExternalLink, Mail, MessageCircle, Phone } from "lucide-react";

import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buildWhatsAppLink } from "@/lib/integrations/whatsapp/link";
import { productLabel } from "@/features/products/product-label";
import { cn } from "@/lib/utils";
import { formatDate, formatDateTime, formatRelative } from "@/lib/utils/format";

import {
  CREDIT_STATUS_LABELS,
  formatFolio,
  PAYMENT_INSTRUMENT_LABELS,
  PAYMENT_METHOD_LABELS,
} from "../prospect-labels";
import type { ProspectDetail } from "../queries/get-prospect-detail";
import { TemperatureBadge } from "./temperature-badge";

const FIELDS = "grid gap-x-6 gap-y-4 sm:grid-cols-2";

function Row({
  label,
  wide,
  children,
}: {
  label: string;
  /** Long text takes the whole row. */
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("min-w-0", wide && "sm:col-span-2")}>
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}

/** Read-only information cards for the prospect detail page. */
export function ProspectInfoCards({ prospect }: { prospect: ProspectDetail }) {
  const wa = prospect.phone ? buildWhatsAppLink(prospect.phone) : null;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="lg:col-start-2 lg:row-start-1">
        <CardHeader>
          <CardTitle>Contacto</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className={FIELDS}>
            <Row label="Teléfono">
              {prospect.phone ? (
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`tel:${prospect.phone}`}
                    className="inline-flex items-center gap-1 hover:underline"
                  >
                    <Phone className="size-4" />
                    {prospect.phone}
                  </a>
                  {wa ? (
                    <Button
                      asChild
                      variant="outline"
                      size="xs"
                      title="Abre WhatsApp en tu dispositivo (acción manual)"
                    >
                      <a href={wa} target="_blank" rel="noopener noreferrer">
                        <MessageCircle />
                        WhatsApp
                        <ExternalLink className="size-3" />
                      </a>
                    </Button>
                  ) : null}
                </div>
              ) : (
                "—"
              )}
            </Row>
            <Row label="Correo">
              {prospect.email ? (
                <a
                  href={`mailto:${prospect.email}`}
                  title={prospect.email}
                  className="flex min-w-0 items-center gap-1 hover:underline"
                >
                  <Mail className="size-4 shrink-0" />
                  <span className="truncate">{prospect.email}</span>
                </a>
              ) : (
                "—"
              )}
            </Row>
            <Row label="Método">{prospect.contactMethod?.label ?? "—"}</Row>
            <Row label="Origen">{prospect.source?.label ?? "—"}</Row>
          </dl>
        </CardContent>
      </Card>

      <Card className="lg:col-start-1 lg:row-span-2 lg:row-start-1">
        <CardHeader>
          <CardTitle>Información comercial</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className={FIELDS}>
            <Row label="Folio">{formatFolio(prospect.folio)}</Row>
            <Row label="Temperatura">
              <TemperatureBadge temperature={prospect.temperature} size="sm" />
            </Row>
            <Row label="Etapa">
              <StatusBadge label={prospect.stage.name} color={prospect.stage.color} size="sm" />
            </Row>
            <Row label="Sucursal">{prospect.branch.name}</Row>
            <Row label="Responsable">
              {prospect.assignedUser?.name ?? (
                <span className="text-muted-foreground">Sin asignar</span>
              )}
            </Row>
            <Row label={prospect.products.length > 1 ? "Motos de interés" : "Moto de interés"}>
              {prospect.products.length === 0 ? (
                "—"
              ) : (
                <ul className="flex flex-col gap-0.5">
                  {prospect.products.map((p) => (
                    <li key={p.id}>
                      {productLabel(p)}
                      {p.quantity > 1 ? (
                        <span className="text-muted-foreground"> × {p.quantity}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </Row>
            <Row label="Fecha de compra">
              {prospect.expectedPurchaseDate
                ? formatDate(`${prospect.expectedPurchaseDate}T12:00:00`)
                : "—"}
            </Row>
            <Row label="Método de pago">
              {prospect.paymentMethod ? PAYMENT_METHOD_LABELS[prospect.paymentMethod] : "—"}
              {prospect.paymentInstrument ? (
                <span className="text-muted-foreground">
                  {" "}
                  · {PAYMENT_INSTRUMENT_LABELS[prospect.paymentInstrument]}
                </span>
              ) : null}
            </Row>
            {prospect.paymentMethod === "financed" ? (
              <>
                <Row label="Financiera">{prospect.financingCompany?.label ?? "—"}</Row>
                <Row label="Crédito">
                  {prospect.creditStatus ? CREDIT_STATUS_LABELS[prospect.creditStatus] : "—"}
                </Row>
              </>
            ) : null}
            <Row label="Enganche">{prospect.hasDownPayment ? "Apartado" : "No"}</Row>
            {prospect.lostReason ? (
              <Row label="Motivo de cancelación" wide>
                <p className="text-destructive whitespace-pre-wrap">{prospect.lostReason}</p>
                {prospect.lostAt ? (
                  <span className="text-muted-foreground text-sm">
                    {formatDateTime(prospect.lostAt)}
                  </span>
                ) : null}
              </Row>
            ) : null}
            <Row label="Notas" wide>
              {prospect.notes ? <p className="whitespace-pre-wrap">{prospect.notes}</p> : "—"}
            </Row>
          </dl>
        </CardContent>
      </Card>

      <Card className="lg:col-start-2 lg:row-start-2">
        <CardHeader>
          <CardTitle>Fechas</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className={FIELDS}>
            <Row label="Creado">
              {formatDateTime(prospect.createdAt)}
              {prospect.createdBy ? (
                <span className="text-muted-foreground block text-sm">
                  por {prospect.createdBy.name}
                </span>
              ) : null}
            </Row>
            <Row label="Último contacto">{formatRelative(prospect.lastContactAt)}</Row>
            <Row label="Cambio de etapa">{formatRelative(prospect.stageChangedAt)}</Row>
            <Row label="Convertido">
              {prospect.convertedAt ? formatDateTime(prospect.convertedAt) : "—"}
            </Row>
            <Row label="Última actividad">{formatRelative(prospect.lastActivityAt)}</Row>
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}
