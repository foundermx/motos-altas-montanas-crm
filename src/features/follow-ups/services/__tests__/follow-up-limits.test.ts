import { describe, expect, it } from "vitest";

import { toDateTimeLocalValue } from "@/components/shared/datetime-local";

import {
  closedLeadFollowUpMessage,
  defaultFollowUpDueAt,
  DEFAULT_FOLLOW_UP_RESCHEDULE_DAYS,
  exceedsFollowUpHorizon,
  isOverdueLocked,
  isPastDueAt,
  latestRescheduleDueAt,
  MAX_OVERDUE_RESCHEDULES,
  overdueReschedulesLeft,
  tenantFollowUpRescheduleDays,
} from "../follow-up-limits";

const CUTOFF = new Date("2026-11-04T06:00:00.000Z");
const OVERDUE = {
  status: "pending",
  dueAt: new Date("2026-11-03T20:00:00.000Z"),
  overdueRescheduleCount: 0,
};

describe("isOverdueLocked()", () => {
  it("locks a seller's pending follow-up from before today", () => {
    expect(isOverdueLocked({ role: "seller" }, OVERDUE, CUTOFF)).toBe(true);
  });

  it("does not lock what is due today or no longer pending", () => {
    const today = { ...OVERDUE, dueAt: new Date("2026-11-04T06:00:00.000Z") };
    expect(isOverdueLocked({ role: "seller" }, today, CUTOFF)).toBe(false);
    expect(isOverdueLocked({ role: "seller" }, { ...OVERDUE, status: "completed" }, CUTOFF)).toBe(
      false,
    );
  });

  it("keeps locking a follow-up the seller already rescheduled while overdue", () => {
    const moved = {
      ...OVERDUE,
      dueAt: new Date("2026-11-05T20:00:00.000Z"),
      overdueRescheduleCount: 1,
    };
    expect(isOverdueLocked({ role: "seller" }, moved, CUTOFF)).toBe(true);
    expect(isOverdueLocked({ role: "seller" }, { ...moved, status: "completed" }, CUTOFF)).toBe(
      false,
    );
    expect(isOverdueLocked({ role: "branch_manager" }, moved, CUTOFF)).toBe(false);
  });

  it("does not lock managers", () => {
    expect(isOverdueLocked({ role: "branch_manager" }, OVERDUE, CUTOFF)).toBe(false);
    expect(isOverdueLocked({ role: "general_manager" }, OVERDUE, CUTOFF)).toBe(false);
    expect(isOverdueLocked({ role: "admin" }, OVERDUE, CUTOFF)).toBe(false);
  });
});

describe("overdueReschedulesLeft()", () => {
  it("counts down to zero and never goes negative", () => {
    expect(overdueReschedulesLeft(0)).toBe(MAX_OVERDUE_RESCHEDULES);
    expect(overdueReschedulesLeft(MAX_OVERDUE_RESCHEDULES - 1)).toBe(1);
    expect(overdueReschedulesLeft(MAX_OVERDUE_RESCHEDULES)).toBe(0);
    expect(overdueReschedulesLeft(MAX_OVERDUE_RESCHEDULES + 3)).toBe(0);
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

describe("isPastDueAt()", () => {
  const now = new Date("2026-12-16T18:00:42.000Z");

  it("flags yesterday and an earlier minute today", () => {
    expect(isPastDueAt(new Date("2026-12-15T18:00:00.000Z"), now)).toBe(true);
    expect(isPastDueAt(new Date("2026-12-16T17:59:00.000Z"), now)).toBe(true);
  });

  it("accepts the current minute (the date input has no seconds) and later", () => {
    expect(isPastDueAt(new Date("2026-12-16T18:00:00.000Z"), now)).toBe(false);
    expect(isPastDueAt(new Date("2026-12-17T16:00:00.000Z"), now)).toBe(false);
  });
});

describe("defaultFollowUpDueAt()", () => {
  it("is tomorrow at 10:00 in Mexico City, also after 18:00 there (already tomorrow in UTC)", () => {
    process.env.TZ = "UTC";
    const at8pm = new Date("2026-12-17T02:00:00.000Z"); // 20:00 on 16 Dec in Mexico City
    const due = defaultFollowUpDueAt(at8pm, "America/Mexico_City");
    expect(due.toISOString()).toBe("2026-12-17T16:00:00.000Z");
    expect(toDateTimeLocalValue(due, "America/Mexico_City")).toBe("2026-12-17T10:00");
  });

  it("is still tomorrow early in the morning", () => {
    const at7am = new Date("2026-12-16T13:00:00.000Z"); // 07:00 on 16 Dec in Mexico City
    expect(defaultFollowUpDueAt(at7am, "America/Mexico_City").toISOString()).toBe(
      "2026-12-17T16:00:00.000Z",
    );
  });
});

describe("closedLeadFollowUpMessage() (50)", () => {
  it("a sale or a lost lead takes no new follow-ups", () => {
    expect(closedLeadFollowUpMessage({ category: "converted", name: "Vendido" })).toBe(
      "El prospecto está en «Vendido»: ya no se le programan seguimientos",
    );
    expect(closedLeadFollowUpMessage({ category: "not_interested", name: "Perdido" })).toMatch(
      /Perdido/,
    );
  });

  it("every open stage still takes them", () => {
    for (const category of ["new", "contacted", "interested", "follow_up"] as const) {
      expect(closedLeadFollowUpMessage({ category, name: "X" })).toBeNull();
    }
  });
});
