import { describe, expect, it } from "vitest";

import { groupNotices } from "../group-notices";

const n = (id: number, kind: string) => ({ id, kind });

describe("groupNotices()", () => {
  it("folds repeated kinds under the newest one and keeps the order", () => {
    const out = groupNotices([
      n(1, "stale_lead"),
      n(2, "exception_requested"),
      n(3, "stale_lead"),
      n(4, "exception_requested"),
      n(5, "stale_lead"),
    ]);
    // Requests are never folded: each one needs its own answer.
    expect(out.map((x) => x.id)).toEqual([1, 2, 4]);
    expect(out[0]?.similar.map((x) => x.id)).toEqual([3, 5]);
  });
});
