import { isValidPhone, normalizePhone } from "@/lib/utils/phone";

/**
 * Manual "open WhatsApp" deep link. This is NOT an integration — it only opens the user's
 * WhatsApp client with a prefilled message. Safe to use from client components.
 */
export function buildWhatsAppLink(
  phone: string,
  text?: string,
  defaultCountryCode = "52",
): string | null {
  // National number with the country code: "044 55…" or "52 1 55…" would open the wrong chat.
  const digits = isValidPhone(phone) ? normalizePhone(phone)! : phone.replace(/\D/g, "");
  if (digits.length < 8) return null;
  const withCountry = digits.length <= 10 ? `${defaultCountryCode}${digits}` : digits;
  const q = text ? `?text=${encodeURIComponent(text)}` : "";
  return `https://wa.me/${withCountry}${q}`;
}
