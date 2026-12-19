import { describe, expect, it } from "vitest";

import { splitPortfolio } from "../split-portfolio";

const lead = (id: string, branchId = "centro") => ({ id, name: id, branchId });
const seller = (userId: string, branchId = "centro") => ({ userId, name: userId, branchId });

describe("splitPortfolio()", () => {
  it("shares evenly between the chosen sellers", () => {
    const { owners } = splitPortfolio(
      ["1", "2", "3", "4", "5"].map((i) => lead(i)),
      [seller("bea"), seller("caro")],
    );
    expect([...owners.values()]).toEqual(["bea", "caro", "bea", "caro", "bea"]);
  });

  it("never crosses branches: those leads are reported, not given away", () => {
    const { owners, orphans } = splitPortfolio([lead("1"), lead("2", "norte")], [seller("bea")]);
    expect(owners.get("1")).toBe("bea");
    expect(orphans.map((l) => l.id)).toEqual(["2"]);
  });

  it("each branch's leads go to that branch's sellers", () => {
    const { owners } = splitPortfolio(
      [lead("1", "norte"), lead("2"), lead("3", "norte")],
      [seller("bea"), seller("nico", "norte")],
    );
    expect(Object.fromEntries(owners)).toEqual({ "1": "nico", "2": "bea", "3": "nico" });
  });
});
