import { productLabel } from "../product-label";

/** Message "Cotizar" leaves ready in WhatsApp; the seller picks the chat and may edit it. */
export function productQuoteText(
  p: {
    name: string;
    brand: string | null;
    model: string | null;
    year: number | null;
    description: string | null;
  },
  /** Already formatted; "—" when the product has no price. */
  price: string,
  tenantName: string,
): string {
  return [
    `Hola, te comparto la información de la ${productLabel(p)}${p.year ? ` ${p.year}` : ""}:`,
    price === "—" ? null : `Precio de contado: ${price}`,
    p.description,
    `${tenantName}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}
