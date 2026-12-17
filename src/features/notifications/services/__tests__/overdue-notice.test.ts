import { describe, expect, it } from "vitest";

import { overdueNoticeTitle, withLiveOverdue } from "../overdue-notice";

const day = (d: number) => new Date(`2026-12-${String(d).padStart(2, "0")}T14:00:00.000Z`);
const notice = (d: number, readAt: Date | null = null) => ({
  id: `overdue-${d}`,
  kind: "follow_ups_overdue",
  title: "Tienes 1 seguimiento vencido",
  readAt,
  createdAt: day(d),
});
const other = {
  id: "today",
  kind: "follow_ups_due_today",
  title: "Hoy tienes 2",
  readAt: null,
  createdAt: day(16),
};

describe("overdueNoticeTitle()", () => {
  it("says how many follow-ups are overdue", () => {
    expect(overdueNoticeTitle(1)).toBe("Tienes 1 seguimiento vencido");
    expect(overdueNoticeTitle(3)).toBe("Tienes 3 seguimientos vencidos");
  });
});

describe("withLiveOverdue()", () => {
  it("shows the overdue notice with the live count, in date order", () => {
    const r = withLiveOverdue([other], notice(15), 2, 20);
    expect(r.items.map((n) => n.id)).toEqual(["today", "overdue-15"]);
    expect(r.items[1]?.title).toBe("Tienes 2 seguimientos vencidos");
    expect(r.unread).toBe(2);
  });

  it("hides the notice once nothing is overdue (completed or rescheduled)", () => {
    const r = withLiveOverdue([other], notice(16), 0, 20);
    expect(r.items.map((n) => n.id)).toEqual(["today"]);
    expect(r.unread).toBe(1);
  });

  it("does not count a notice the user already read", () => {
    const r = withLiveOverdue([], notice(16, day(16)), 1, 20);
    expect(r.items).toHaveLength(1);
    expect(r.unread).toBe(0);
  });

  it("never counts a notice the menu does not show", () => {
    // Prod case: 41 stale overdue copies hid an older unread notice → badge 1, empty menu.
    const old = { ...other, id: "authorized", kind: "exception_approved", createdAt: day(1) };
    expect(withLiveOverdue([old], notice(16), 0, 20)).toEqual({ items: [old], unread: 1 });
    expect(withLiveOverdue([], notice(16), 0, 20)).toEqual({ items: [], unread: 0 });
    // More unread than fit: the badge says what the list holds.
    const many = Array.from({ length: 25 }, (_, i) => ({ ...other, id: `n${i}` }));
    const r = withLiveOverdue(many, null, 0, 20);
    expect(r.items).toHaveLength(20);
    expect(r.unread).toBe(20);
  });
});
