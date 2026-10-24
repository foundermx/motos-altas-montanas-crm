import { describe, expect, it } from "vitest";

import { countPhoneDigits, normalizePhone } from "../phone";

describe("normalizePhone()", () => {
  it("keeps digits only and the last 10 (national number)", () => {
    expect(normalizePhone("272-123-4567")).toBe("2721234567");
    expect(normalizePhone("+52 (272) 123 4567")).toBe("2721234567");
    expect(normalizePhone("52 1 272 123 4567")).toBe("2721234567");
    expect(normalizePhone("2721234567")).toBe("2721234567");
  });

  it("returns null without digits", () => {
    expect(normalizePhone("")).toBeNull();
    expect(normalizePhone(null)).toBeNull();
    expect(normalizePhone(" - ")).toBeNull();
  });

  it("counts digits", () => {
    expect(countPhoneDigits("+52 (272) 123")).toBe(8);
  });
});
