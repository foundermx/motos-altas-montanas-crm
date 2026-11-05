import { describe, expect, it } from "vitest";

import {
  DEFAULT_FOLLOW_UP_RESCHEDULE_DAYS,
  exceedsFollowUpHorizon,
  isOverdueLocked,
  latestRescheduleDueAt,
  tenantFollowUpRescheduleDays,
} from "../follow-up-limits";

const CUTOFF = new Date("2026-11-04T06:00:00.000Z");
const OVERDUE = { status: "pending", dueAt: new Date("2026-11-03T20:00:00.000Z") };

describe("isOverdueLocked()", () => {
  it("locks a seller's pending follow-up from before today", () => {
    expect(isOverdueLocked({ role: "seller" }, OVERDUE, CUTOFF)).toBe(true);
  });

  it("does not lock what is due today or no longer pending", () => {
    const today = { status: "pending", dueAt: new Date("2026-11-04T06:00:00.000Z") };
    expect(isOverdueLocked({ role: "seller" }, today, CUTOFF)).toBe(false);
    expect(isOverdueLocked({ role: "seller" }, { ...OVERDUE, status: "completed" }, CUTOFF)).toBe(
      false,
    );
  });

  it("does not lock managers", () => {
    expect(isOverdueLocked({ role: "branch_manager" }, OVERDUE, CUTOFF)).toBe(false);
    expect(isOverdueLocked({ role: "general_manager" }, OVERDUE, CUTOFF)).toBe(false);
    expect(isOverdueLocked({ role: "admin" }, OVERDUE, CUTOFF)).toBe(false);
  });
});

describe("exceedsFollowUpHorizon()", () => {
  const now = new Date("2026-11-04T12:00:00.000Z");
  it("allows up to 12 months ahead", () => {
    expect(exceedsFollowUpHorizon(new Date("2027-11-04T12:00:00.000Z"), now)).toBe(false);
    expect(exceedsFollowUpHorizon(new Date("2027-11-05T12:00:00.000Z"), now)).toBe(true);
    expect(exceedsFollowUpHorizon(new Date("2099-01-01T00:00:00.000Z"), now)).toBe(true);
  });
});

describe("latestRescheduleDueAt()", () => {
  it("ends at the end of the last allowed day in the tenant's zone", () => {
    const limit = latestRescheduleDueAt(
      new Date("2026-11-04T18:00:00.000Z"),
      7,
      "America/Mexico_City",
    );
    expect(limit.toISOString()).toBe("2026-11-12T05:59:59.999Z");
  });
});

describe("tenantFollowUpRescheduleDays()", () => {
  it("uses the configured option and falls back on anything else", () => {
    expect(tenantFollowUpRescheduleDays({ followUpRescheduleDays: 30 })).toBe(30);
    expect(tenantFollowUpRescheduleDays({ followUpRescheduleDays: 45 })).toBe(
      DEFAULT_FOLLOW_UP_RESCHEDULE_DAYS,
    );
    expect(tenantFollowUpRescheduleDays({})).toBe(DEFAULT_FOLLOW_UP_RESCHEDULE_DAYS);
  });
});
