import { describe, expect, it } from "vitest";

import { AppError } from "@/lib/errors/app-error";

import { assertCanDeactivateCatalogItem } from "../catalog-item-rules";
import {
  assertCanBeDefault,
  assertCanDeactivateStage,
  assertDefaultFlagChange,
  assertValidReorder,
  otherDefaultIds,
  sortOrderFor,
  type StageLike,
} from "../stage-rules";

const stages: StageLike[] = [
  { id: "a", name: "Nuevo", isDefault: true, isActive: true },
  { id: "b", name: "Contactado", isDefault: false, isActive: true },
  { id: "c", name: "Perdido", isDefault: false, isActive: false },
];

function codeOf(fn: () => void): string | null {
  try {
    fn();
    return null;
  } catch (e) {
    return e instanceof AppError ? e.code : "OTHER";
  }
}

describe("assertCanDeactivateStage", () => {
  it("allows deactivating a non-default stage when others remain active", () => {
    expect(() => assertCanDeactivateStage(stages, "b")).not.toThrow();
  });

  it("rejects deactivating the default stage", () => {
    expect(codeOf(() => assertCanDeactivateStage(stages, "a"))).toBe("BUSINESS_RULE");
  });

  it("rejects deactivating the last active stage", () => {
    const only: StageLike[] = [
      { id: "x", name: "Única", isDefault: false, isActive: true },
      { id: "y", name: "Inactiva", isDefault: false, isActive: false },
    ];
    expect(codeOf(() => assertCanDeactivateStage(only, "x"))).toBe("BUSINESS_RULE");
  });

  it("is a no-op for an already inactive stage", () => {
    expect(() => assertCanDeactivateStage(stages, "c")).not.toThrow();
  });

  it("reports unknown ids as NOT_FOUND", () => {
    expect(codeOf(() => assertCanDeactivateStage(stages, "zzz"))).toBe("NOT_FOUND");
  });
});

describe("assertCanBeDefault / assertDefaultFlagChange", () => {
  it("requires the default stage to be active", () => {
    expect(codeOf(() => assertCanBeDefault(stages[2]!))).toBe("BUSINESS_RULE");
    expect(() => assertCanBeDefault(stages[1]!)).not.toThrow();
  });

  it("does not allow clearing the default flag directly", () => {
    expect(codeOf(() => assertDefaultFlagChange(stages[0]!, false))).toBe("BUSINESS_RULE");
    expect(() => assertDefaultFlagChange(stages[0]!, true)).not.toThrow();
  });

  it("allows promoting an active stage and rejects promoting an inactive one", () => {
    expect(() => assertDefaultFlagChange(stages[1]!, true)).not.toThrow();
    expect(codeOf(() => assertDefaultFlagChange(stages[2]!, true))).toBe("BUSINESS_RULE");
    expect(() => assertDefaultFlagChange(stages[1]!, false)).not.toThrow();
  });
});

describe("assertValidReorder", () => {
  const ids = ["a", "b", "c"];

  it("accepts a permutation of all ids", () => {
    expect(() => assertValidReorder(ids, ["c", "a", "b"])).not.toThrow();
  });

  it("rejects duplicates, missing and unknown ids", () => {
    expect(codeOf(() => assertValidReorder(ids, ["a", "a", "b"]))).toBe("VALIDATION");
    expect(codeOf(() => assertValidReorder(ids, ["a", "b"]))).toBe("VALIDATION");
    expect(codeOf(() => assertValidReorder(ids, ["a", "b", "c", "d"]))).toBe("VALIDATION");
    expect(codeOf(() => assertValidReorder(ids, ["a", "b", "z"]))).toBe("VALIDATION");
  });
});

describe("helpers", () => {
  it("spaces sort orders by 10", () => {
    expect([0, 1, 2].map(sortOrderFor)).toEqual([10, 20, 30]);
  });

  it("lists the defaults to demote", () => {
    expect(otherDefaultIds(stages, "b")).toEqual(["a"]);
    expect(otherDefaultIds(stages, "a")).toEqual([]);
  });
});

describe("assertCanDeactivateCatalogItem", () => {
  const items = [
    { id: "1", isActive: true },
    { id: "2", isActive: true },
    { id: "3", isActive: false },
  ];

  it("allows deactivating when another active item remains", () => {
    expect(() => assertCanDeactivateCatalogItem(items, "1")).not.toThrow();
  });

  it("rejects deactivating the last active item of the type", () => {
    expect(codeOf(() => assertCanDeactivateCatalogItem([items[0]!, items[2]!], "1"))).toBe(
      "BUSINESS_RULE",
    );
  });

  it("is a no-op for inactive items and NOT_FOUND for unknown ids", () => {
    expect(() => assertCanDeactivateCatalogItem(items, "3")).not.toThrow();
    expect(codeOf(() => assertCanDeactivateCatalogItem(items, "9"))).toBe("NOT_FOUND");
  });
});
