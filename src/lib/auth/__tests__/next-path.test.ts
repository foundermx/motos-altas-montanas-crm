import { describe, expect, it } from "vitest";

import { loginPath, safeNextPath } from "../next-path";

describe("safeNextPath", () => {
  it("keeps internal paths with their query and hash", () => {
    expect(safeNextPath("/prospects/abc")).toBe("/prospects/abc");
    expect(safeNextPath("/follow-ups?status=overdue")).toBe("/follow-ups?status=overdue");
    expect(safeNextPath("/authorizations#phone-changes-title")).toBe(
      "/authorizations#phone-changes-title",
    );
  });

  it("refuses anything that could leave the CRM", () => {
    for (const evil of [
      "//evil.com",
      "/\\evil.com",
      "/\t/evil.com",
      "https://evil.com/prospects",
      "javascript:alert(1)",
      "prospects/abc",
      "",
      null,
      42,
    ]) {
      expect(safeNextPath(evil)).toBeNull();
    }
  });

  it("drops what is not worth coming back to", () => {
    expect(safeNextPath("/")).toBeNull();
    expect(safeNextPath("/login?next=/x")).toBeNull();
    expect(safeNextPath("/prospects/abc?_rsc=1x2y")).toBe("/prospects/abc");
  });
});

describe("loginPath", () => {
  it("carries the way back, encoded", () => {
    expect(loginPath("/follow-ups?status=overdue")).toBe(
      "/login?next=%2Ffollow-ups%3Fstatus%3Doverdue",
    );
    expect(loginPath("//evil.com")).toBe("/login");
    expect(loginPath(null)).toBe("/login");
  });
});
