import { describe, expect, it } from "vitest";

import { initials } from "../format";

describe("initials()", () => {
  it("skips emojis and symbols instead of cutting them in half", () => {
    expect(initials("Prueba 🏍️ Lupita")).toBe("PL");
    expect(initials("🏍️ Moto")).toBe("M");
    expect(initials("(Ana) - López")).toBe("AL");
  });

  it("keeps accented letters and plain names working", () => {
    expect(initials("Ángel Ñúñez")).toBe("ÁÑ");
    expect(initials("ana maría lópez")).toBe("AM");
    expect(initials("Rafa")).toBe("R");
    expect(initials("")).toBe("");
  });

  it("never returns a lone surrogate", () => {
    expect(initials("😀 😀")).toBe("");
  });
});
