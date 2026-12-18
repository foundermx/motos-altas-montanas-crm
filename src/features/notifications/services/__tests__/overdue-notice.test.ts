import { describe, expect, it } from "vitest";

import {
  moreOverdueThan,
  overdueNoticeTitle,
  expireSameDayNotices,
  someoneNewIsLate,
  teamOverdueText,
  withLiveOverdue,
} from "../overdue-notice";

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

describe("team overdue notice (43)", () => {
  it("names who is late with the live counts, most overdue first", () => {
    expect(
      teamOverdueText([
        { name: "Arturo Zilli", overdue: 3 },
        { name: "Rafael Zilli", overdue: 4 },
      ]),
    ).toEqual({
      title: "2 integrantes con seguimientos vencidos",
      body: "Rafael Zilli (4), Arturo Zilli (3)",
    });
  });

  it("is unread again only when someone new falls behind, not when a count changes", () => {
    const morning = "Arturo Zilli (3)";
    expect(someoneNewIsLate(morning, [{ name: "Arturo Zilli", overdue: 6 }])).toBe(false);
    expect(
      someoneNewIsLate(morning, [
        { name: "Arturo Zilli", overdue: 6 },
        { name: "Rafael Zilli", overdue: 4 },
      ]),
    ).toBe(true);
    expect(someoneNewIsLate(null, [{ name: "Rafael Zilli", overdue: 1 }])).toBe(true);
  });
});

describe("expireSameDayNotices() (47)", () => {
  const dayStart = new Date("2026-12-17T06:00:00.000Z"); // 17 dic 00:00 in Mexico City
  const approved = (createdAt: string) => ({
    kind: "exception_approved",
    readAt: null as Date | null,
    createdAt: new Date(createdAt),
  });

  it("an authorization 'para hoy' from an earlier day no longer counts as unread", () => {
    const [old] = expireSameDayNotices([approved("2026-11-03T16:00:00.000Z")], dayStart);
    expect(old?.readAt).not.toBeNull();
  });

  it("today's stays unread, and other kinds are untouched", () => {
    const [today] = expireSameDayNotices([approved("2026-12-17T15:00:00.000Z")], dayStart);
    expect(today?.readAt).toBeNull();
    const [other] = expireSameDayNotices(
      [{ ...approved("2026-11-03T16:00:00.000Z"), kind: "stale_lead" }],
      dayStart,
    );
    expect(other?.readAt).toBeNull();
  });
});

describe("moreOverdueThan() (50)", () => {
  it("is news only when the live count grew past the stored notice", () => {
    expect(moreOverdueThan(overdueNoticeTitle(3), 7)).toBe(true);
    expect(moreOverdueThan(overdueNoticeTitle(7), 7)).toBe(false);
    expect(moreOverdueThan(overdueNoticeTitle(7), 6)).toBe(false);
    expect(moreOverdueThan(overdueNoticeTitle(1), 2)).toBe(true);
  });
});
