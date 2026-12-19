import { describe, expect, it } from "vitest";

import { assignProspectsSchema, transferProspectBranchSchema } from "../../schemas/prospect-schema";
import { pickCreationAssignee } from "../assignee-rules";

const UUID = "11111111-1111-4111-8111-111111111111";

describe("a prospect always has a responsible seller", () => {
  it("creation: a seller is self-assigned, another role must pick someone", () => {
    expect(pickCreationAssignee({ kind: "own", userId: "s1" }, undefined)).toBe("s1");
    expect(() => pickCreationAssignee({ kind: "own", userId: "s1" }, "s2")).toThrow();
    expect(pickCreationAssignee({ kind: "branch", userId: "m1" }, "s2")).toBe("s2");
    expect(() => pickCreationAssignee({ kind: "branch", userId: "m1" }, undefined)).toThrow(
      /vendedor/i,
    );
    expect(() => pickCreationAssignee({ kind: "tenant", userId: "a1" }, null)).toThrow();
  });

  it("'Asignar vendedor' and branch transfer refuse an empty responsible", () => {
    expect(assignProspectsSchema.safeParse({ ids: [UUID], assignedUserId: null }).success).toBe(
      false,
    );
    expect(assignProspectsSchema.safeParse({ ids: [UUID], assignedUserId: "u1" }).success).toBe(
      true,
    );
    expect(
      transferProspectBranchSchema.safeParse({ id: UUID, branchId: UUID, assignedUserId: "" })
        .success,
    ).toBe(false);
    expect(
      transferProspectBranchSchema.safeParse({ id: UUID, branchId: UUID, assignedUserId: "u1" })
        .success,
    ).toBe(true);
  });
});
