import { describe, expect, it } from "vitest";

import {
  canAgreeOnDuplicate,
  duplicateNoticeRecipients,
  phoneDuplicateOwner,
} from "../services/duplicate-rules";

const CENTRO = "11111111-1111-4111-8111-111111111111";
const NORTE = "22222222-2222-4222-8222-222222222222";

describe("whose lead the repeated phone is", () => {
  it("none when nobody has it", () => {
    expect(phoneDuplicateOwner("ana", [])).toBe("none");
  });

  it("own when any live lead with that phone is the new lead's assignee", () => {
    // After an agreement the phone lives in two leads: the oldest one is someone else's.
    const matches = [
      { branchId: CENTRO, assignedUserId: "juan" },
      { branchId: NORTE, assignedUserId: "ana" },
    ];
    expect(phoneDuplicateOwner("ana", matches)).toBe("own");
  });

  it("other when every lead belongs to someone else or to nobody", () => {
    expect(phoneDuplicateOwner("ana", [{ branchId: CENTRO, assignedUserId: "juan" }])).toBe(
      "other",
    );
    expect(phoneDuplicateOwner("ana", [{ branchId: CENTRO, assignedUserId: null }])).toBe("other");
  });
});

describe("who may press «Llegamos a un acuerdo»", () => {
  it("Director and Supervisor, for a lead of any branch", () => {
    expect(canAgreeOnDuplicate({ role: "admin", branchId: null }, CENTRO)).toBe(true);
    expect(canAgreeOnDuplicate({ role: "general_manager", branchId: null }, CENTRO)).toBe(true);
  });

  it("a branch manager only for a lead of their own branch", () => {
    expect(canAgreeOnDuplicate({ role: "branch_manager", branchId: CENTRO }, CENTRO)).toBe(true);
    expect(canAgreeOnDuplicate({ role: "branch_manager", branchId: NORTE }, CENTRO)).toBe(false);
  });

  it("never a seller", () => {
    expect(canAgreeOnDuplicate({ role: "seller", branchId: CENTRO }, CENTRO)).toBe(false);
  });
});

describe("who is told about a blocked registration", () => {
  const members = [
    { userId: "admin", role: "admin" as const, branchId: null },
    { userId: "super", role: "general_manager" as const, branchId: null },
    { userId: "ger-centro", role: "branch_manager" as const, branchId: CENTRO },
    { userId: "ger-norte", role: "branch_manager" as const, branchId: NORTE },
    { userId: "ger-sur", role: "branch_manager" as const, branchId: "sur" },
  ];

  it("the managers of both branches, the Director and the Supervisor; never the actor", () => {
    expect(duplicateNoticeRecipients(members, "ger-norte", [CENTRO, NORTE]).sort()).toEqual(
      ["admin", "ger-centro", "super"].sort(),
    );
  });

  it("one branch involved ⇒ only its managers plus the tenant-wide roles", () => {
    expect(duplicateNoticeRecipients(members, "vendedor", [CENTRO, CENTRO]).sort()).toEqual(
      ["admin", "ger-centro", "super"].sort(),
    );
  });
});
