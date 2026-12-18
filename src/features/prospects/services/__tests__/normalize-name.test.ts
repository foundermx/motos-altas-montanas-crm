import { describe, expect, it } from "vitest";

import { normalizePersonName } from "../normalize-name";

describe("normalizePersonName() — the same name in another format still matches (44)", () => {
  it("ignores case, accents and extra spaces", () => {
    const canonical = normalizePersonName("Andrea", "Rivas Molina");
    expect(canonical).toBe("andrea rivas molina");
    expect(normalizePersonName("ANDREA", "RIVAS MOLINA")).toBe(canonical);
    expect(normalizePersonName("  Ándrea ", "  Rívas   Molína ")).toBe(canonical);
    expect(normalizePersonName("Andrea Rivas", "Molina")).toBe(canonical);
  });

  it("a different name does not match", () => {
    expect(normalizePersonName("Andrea", "Rivas")).not.toBe(
      normalizePersonName("Andrea", "Rivas Molina"),
    );
  });
});
