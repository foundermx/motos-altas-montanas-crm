import {
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Video,
  type LucideIcon,
} from "lucide-react";

const CALL = /llam|tel|phone|call/;
const MESSAGE = /whats|mensaje|sms|chat|text/;

/**
 * Picks an icon for a catalog-driven interaction type by matching common words in its label.
 * Labels are tenant data, so this is a best-effort hint with a neutral fallback — never a rule.
 */
export function interactionTypeIcon(label: string): LucideIcon {
  const l = label.toLowerCase();
  if (CALL.test(l)) return Phone;
  if (MESSAGE.test(l)) return MessageCircle;
  if (/correo|mail|email/.test(l)) return Mail;
  if (/visita|sucursal|presencial|cita/.test(l)) return MapPin;
  if (/video|zoom|meet/.test(l)) return Video;
  return MessageSquare;
}

/**
 * The type a tap on "Llamar" / "WhatsApp" most likely was, to preselect it in the form: the same
 * best-effort hint as the icon (the seller can change it). `undefined` when nothing matches.
 */
export function contactChannelTypeId(
  types: { id: string; label: string }[],
  channel: "call" | "whatsapp",
): string | undefined {
  const pick = (re: RegExp) => types.find((t) => re.test(t.label.toLowerCase()))?.id;
  return channel === "call" ? pick(CALL) : (pick(/whats/) ?? pick(MESSAGE));
}
