import { describe, expect, it } from "vitest";

import {
  DEFAULT_PROSPECT_FILTERS,
  hasActiveProspectFilters,
  parseProspectFilters,
} from "../prospect-filters-schema";

const UUID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("parseProspectFilters()", () => {
  it("returns defaults for an empty query string", () => {
    expect(parseProspectFilters({})).toEqual(DEFAULT_PROSPECT_FILTERS);
  });

  it("parses every supported key", () => {
    const f = parseProspectFilters({
      q: "  ana ",
      branchId: UUID,
      assignedUserId: "user_1",
      stageId: UUID,
      productId: UUID,
      period: "custom",
      from: "2026-09-01",
      to: "2026-09-15",
      page: "3",
      pageSize: "50",
      sort: "lastContactAt",
      dir: "asc",
    });
    expect(f.q).toBe("ana");
    expect(f.branchId).toBe(UUID);
    expect(f.assignedUserId).toBe("user_1");
    expect(f.stageId).toBe(UUID);
    expect(f.productId).toBe(UUID);
    expect(f.period).toBe("custom");
    expect(f.from).toEqual(new Date(2026, 8, 1));
    expect(f.to).toEqual(new Date(2026, 8, 15));
    expect(f.page).toBe(3);
    expect(f.pageSize).toBe(50);
    expect(f.sort).toBe("lastContactAt");
    expect(f.dir).toBe("asc");
  });

  it("ignores invalid values instead of throwing", () => {
    const f = parseProspectFilters({
      branchId: "not-a-uuid",
      stageId: "'; drop table prospects; --",
      productId: "",
      period: "yesterday",
      from: "15/09/2026",
      to: "2026-13-45",
      page: "-1",
      pageSize: "10000",
      sort: "phone",
      dir: "sideways",
    });
    expect(f.branchId).toBeUndefined();
    expect(f.stageId).toBeUndefined();
    expect(f.productId).toBeUndefined();
    expect(f.period).toBeUndefined();
    expect(f.from).toBeUndefined();
    expect(f.to).toBeUndefined();
    expect(f.page).toBe(1);
    expect(f.pageSize).toBe(25);
    expect(f.sort).toBe("nextFollowUpAt");
    expect(f.dir).toBe("asc");
  });

  it("treats empty strings as absent", () => {
    const f = parseProspectFilters({ q: "   ", branchId: "", period: "", sort: "" });
    expect(f.q).toBeUndefined();
    expect(f.branchId).toBeUndefined();
    expect(f.period).toBeUndefined();
    expect(f.sort).toBe("nextFollowUpAt");
  });

  it("takes the first value when a key is repeated", () => {
    const f = parseProspectFilters({ q: ["moto", "otro"], page: ["2", "9"] });
    expect(f.q).toBe("moto");
    expect(f.page).toBe(2);
  });

  it("parses date-only values as local calendar days", () => {
    const f = parseProspectFilters({ from: "2026-01-01" });
    expect(f.from?.getFullYear()).toBe(2026);
    expect(f.from?.getMonth()).toBe(0);
    expect(f.from?.getDate()).toBe(1);
    expect(f.from?.getHours()).toBe(0);
  });
});

describe("hasActiveProspectFilters()", () => {
  it("is false for defaults and pagination/sort only", () => {
    expect(hasActiveProspectFilters(DEFAULT_PROSPECT_FILTERS)).toBe(false);
    expect(
      hasActiveProspectFilters({ ...DEFAULT_PROSPECT_FILTERS, page: 4, sort: "lastContactAt" }),
    ).toBe(false);
  });
  it("is true when any narrowing filter is set", () => {
    expect(hasActiveProspectFilters({ ...DEFAULT_PROSPECT_FILTERS, q: "x" })).toBe(true);
    expect(hasActiveProspectFilters({ ...DEFAULT_PROSPECT_FILTERS, period: "today" })).toBe(true);
    expect(hasActiveProspectFilters({ ...DEFAULT_PROSPECT_FILTERS, stageId: UUID })).toBe(true);
  });
});
