import { describe, expect, it } from "vitest";

import {
  DUE_SOON_AHEAD_MINUTES,
  DUE_SOON_CADENCE_MINUTES,
  dueSoonNotice,
} from "../due-soon-notice";

const followUp = {
  id: "f1",
  prospectId: "p1",
  prospectName: "Juan Pérez",
  title: "Marcarle para hablar de la FT150",
  typeLabel: "Llamada",
  dueAt: new Date("2026-12-30T16:30:00Z"),
};

describe("dueSoonNotice", () => {
  it("says who and when in the tenant's time zone, and opens the lead", () => {
    const n = dueSoonNotice(followUp, "America/Mexico_City");
    expect(n.title).toBe("Juan Pérez · Llamada a las 10:30");
    expect(n.body).toBe("Marcarle para hablar de la FT150");
    expect(n.href).toBe("/prospects/p1");
  });

  it("works without a kind", () => {
    expect(dueSoonNotice({ ...followUp, typeLabel: null }, "UTC").title).toBe(
      "Juan Pérez · Seguimiento a las 16:30",
    );
  });

  it("reminds a rescheduled follow-up again (the time is in the key)", () => {
    const later = dueSoonNotice({ ...followUp, dueAt: new Date("2026-12-30T18:00:00Z") }, "UTC");
    expect(later.dedupeKey).not.toBe(dueSoonNotice(followUp, "UTC").dedupeKey);
  });

  it("looks far enough ahead that no follow-up falls between two late runs", () => {
    // A run may start up to one cadence late, so two runs can be two cadences apart.
    expect(DUE_SOON_AHEAD_MINUTES).toBeGreaterThanOrEqual(2 * DUE_SOON_CADENCE_MINUTES);
  });
});
