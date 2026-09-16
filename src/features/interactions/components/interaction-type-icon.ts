import {
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Video,
  type LucideIcon,
} from "lucide-react";

/**
 * Picks an icon for a catalog-driven interaction type by matching common words in its label.
 * Labels are tenant data, so this is a best-effort hint with a neutral fallback — never a rule.
 */
export function interactionTypeIcon(label: string): LucideIcon {
  const l = label.toLowerCase();
  if (/llam|tel|phone|call/.test(l)) return Phone;
  if (/whats|mensaje|sms|chat|text/.test(l)) return MessageCircle;
  if (/correo|mail|email/.test(l)) return Mail;
  if (/visita|sucursal|presencial|cita/.test(l)) return MapPin;
  if (/video|zoom|meet/.test(l)) return Video;
  return MessageSquare;
}
