import { expect, it } from "vitest";

import { nextDailyRun } from "../services/next-daily-run";

it("is today before the hour and tomorrow from it on", () => {
  const at = (iso: string) => nextDailyRun(new Date(iso), 14).toISOString();
  expect(at("2026-12-19T13:59:00Z")).toBe("2026-12-19T14:00:00.000Z");
  expect(at("2026-12-19T14:00:00Z")).toBe("2026-12-20T14:00:00.000Z");
  expect(at("2026-12-31T20:00:00Z")).toBe("2027-01-01T14:00:00.000Z");
});
