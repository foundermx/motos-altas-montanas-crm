import { format } from "date-fns";

import { inZone } from "@/lib/utils/time-zone";

/**
 * The "unos minutos antes" reminder of one follow-up. It opens the lead, where Llamar and WhatsApp
 * are. Pure, so the job and its test share it.
 */
export const DUE_SOON_KIND = "follow_up_due_soon";

/** How often the job runs (`schedules` in vercel.json). Hobby allows every 15 min, each run up
 *  to 15 min late. */
export const DUE_SOON_CADENCE_MINUTES = 15;
/**
 * A run reminds the follow-ups due within this from now. It must cover the longest gap between two
 * runs (cadence + lateness), or a follow-up could fall between them.
 * ponytail: on Hobby a reminder lands 1–30 min early; on Pro run every 5 min and use 10 here.
 */
export const DUE_SOON_AHEAD_MINUTES = 2 * DUE_SOON_CADENCE_MINUTES;
/** A follow-up the runs just missed is still reminded this long after its time. */
export const DUE_SOON_LATE_MINUTES = 10;

export type DueSoonFollowUp = {
  id: string;
  prospectId: string;
  prospectName: string;
  /** What to do, as the seller wrote it ("Marcarle para hablar de la FT150"). */
  title: string;
  /** Kind from the tenant's catalog (Llamada, Mensaje, Visita…), if one was picked. */
  typeLabel: string | null;
  dueAt: Date;
};

export function dueSoonNotice(f: DueSoonFollowUp, timeZone: string) {
  const time = format(inZone(f.dueAt, timeZone), "HH:mm");
  return {
    kind: DUE_SOON_KIND,
    title: `${f.prospectName} · ${f.typeLabel ?? "Seguimiento"} a las ${time}`.slice(0, 160),
    body: f.title,
    href: `/prospects/${f.prospectId}`,
    // The time is part of the key, so a rescheduled follow-up is reminded again at its new time.
    dedupeKey: `due-soon:${f.id}:${f.dueAt.toISOString()}`,
  } as const;
}
