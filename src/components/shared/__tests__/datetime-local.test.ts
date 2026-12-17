import { describe, expect, it } from "vitest";

import {
  dateTimeLocalToIso,
  parseDateTimeLocalValue,
  toDateTimeLocalValue,
} from "../datetime-local";

// The tester's browser ran in UTC: these helpers must not depend on the machine's zone.
process.env.TZ = "UTC";
const MX = "America/Mexico_City";

describe("datetime-local helpers speak the business time zone", () => {
  it("shows an instant as Mexico City wall-clock time", () => {
    expect(toDateTimeLocalValue(new Date("2026-12-17T02:00:00.000Z"), MX)).toBe("2026-12-16T20:00");
  });

  it("reads what the user typed as Mexico City time", () => {
    expect(dateTimeLocalToIso("2026-12-16T20:00", MX)).toBe("2026-12-17T02:00:00.000Z");
    expect(parseDateTimeLocalValue("2026-07-01T09:30", MX)?.toISOString()).toBe(
      "2026-07-01T15:30:00.000Z",
    );
  });

  it("rejects empty or malformed values", () => {
    expect(parseDateTimeLocalValue("", MX)).toBeNull();
    expect(parseDateTimeLocalValue("mañana", MX)).toBeNull();
    expect(dateTimeLocalToIso("2026-13-40T99:99", MX)).toBe("");
  });
});
