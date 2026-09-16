import { describe, expect, it } from "vitest";

import {
  bucketCounts,
  bucketFollowUps,
  bucketFor,
  groupByWeekDay,
  weekStartOf,
} from "../services/bucket-follow-ups";

// Wednesday 2026-09-16 10:00 local time.
const now = new Date(2026, 8, 16, 10, 0, 0);
const at = (y: number, m: number, d: number, h = 9, min = 0) => new Date(y, m - 1, d, h, min);

describe("bucketFor()", () => {
  it("anything before the start of today is overdue", () => {
    expect(bucketFor(at(2026, 9, 15, 23, 59), now)).toBe("overdue");
    expect(bucketFor(at(2026, 1, 1), now)).toBe("overdue");
  });
  it("earlier today is still 'today', not overdue", () => {
    expect(bucketFor(at(2026, 9, 16, 0, 0), now)).toBe("today");
    expect(bucketFor(at(2026, 9, 16, 8, 0), now)).toBe("today");
    expect(bucketFor(at(2026, 9, 16, 23, 59), now)).toBe("today");
  });
  it("tomorrow through today+7 (end of day) is upcoming", () => {
    expect(bucketFor(at(2026, 9, 17, 0, 0), now)).toBe("upcoming");
    expect(bucketFor(at(2026, 9, 23, 23, 59), now)).toBe("upcoming");
  });
  it("after today+7 is later", () => {
    expect(bucketFor(at(2026, 9, 24, 0, 0), now)).toBe("later");
    expect(bucketFor(at(2026, 12, 1), now)).toBe("later");
  });
});

describe("bucketFollowUps()", () => {
  it("groups items and preserves the input order inside each bucket", () => {
    const items = [
      { id: "a", dueAt: at(2026, 9, 10) },
      { id: "b", dueAt: at(2026, 9, 16, 12) },
      { id: "c", dueAt: at(2026, 9, 18) },
      { id: "d", dueAt: at(2026, 10, 30) },
      { id: "e", dueAt: at(2026, 9, 12) },
    ];
    const b = bucketFollowUps(items, now);
    expect(b.overdue.map((i) => i.id)).toEqual(["a", "e"]);
    expect(b.today.map((i) => i.id)).toEqual(["b"]);
    expect(b.upcoming.map((i) => i.id)).toEqual(["c"]);
    expect(b.later.map((i) => i.id)).toEqual(["d"]);
    expect(bucketCounts(b)).toEqual({ overdue: 2, today: 1, upcoming: 1, later: 1 });
  });
  it("handles an empty list", () => {
    expect(bucketCounts(bucketFollowUps([], now))).toEqual({
      overdue: 0,
      today: 0,
      upcoming: 0,
      later: 0,
    });
  });
});

describe("week helpers", () => {
  it("weeks start on Monday", () => {
    const monday = weekStartOf(now);
    expect(monday.getDay()).toBe(1);
    expect(monday.getDate()).toBe(14);
    // A Sunday belongs to the week that started the previous Monday.
    expect(weekStartOf(at(2026, 9, 20)).getDate()).toBe(14);
  });
  it("groupByWeekDay yields 7 days and drops items outside the week", () => {
    const week = groupByWeekDay(
      [
        { id: "mon", dueAt: at(2026, 9, 14, 8) },
        { id: "sun", dueAt: at(2026, 9, 20, 22) },
        { id: "next", dueAt: at(2026, 9, 21, 1) },
        { id: "prev", dueAt: at(2026, 9, 13, 23) },
      ],
      weekStartOf(now),
    );
    expect(week).toHaveLength(7);
    expect(week[0]?.items.map((i) => i.id)).toEqual(["mon"]);
    expect(week[6]?.items.map((i) => i.id)).toEqual(["sun"]);
    expect(week.flatMap((d) => d.items).map((i) => i.id)).toEqual(["mon", "sun"]);
  });
});
