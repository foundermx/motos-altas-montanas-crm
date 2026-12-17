import { describe, expect, it } from "vitest";

import { canDeleteInteraction } from "../can-delete-interaction";

describe("canDeleteInteraction()", () => {
  it("never lets a seller delete, not even an interaction they logged", () => {
    expect(canDeleteInteraction({ role: "seller" })).toBe(false);
  });

  it("lets managers and admins delete any interaction they can see", () => {
    for (const role of ["branch_manager", "general_manager", "admin"] as const) {
      expect(canDeleteInteraction({ role })).toBe(true);
    }
  });
});
