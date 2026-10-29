import { describe, expect, it } from "vitest";

import { AppError } from "@/lib/errors/app-error";
import { ROLES } from "@/lib/permissions/roles";

import {
  assertCanManageMembership,
  assertRoleAssignment,
  assignableRoles,
  canManageUsers,
  canManageMembership,
  canSetMembershipActive,
  visibleRoles,
  wouldRemoveLastActiveAdmin,
  type MembershipActor,
} from "../membership-rules";

const BRANCH_A = "11111111-1111-4111-8111-111111111111";
const BRANCH_B = "22222222-2222-4222-8222-222222222222";

const admin: MembershipActor = { userId: "u-admin", role: "admin", branchId: null };
const generalManager: MembershipActor = { userId: "u-gm", role: "general_manager", branchId: null };
const managerA: MembershipActor = { userId: "u-mgr-a", role: "branch_manager", branchId: BRANCH_A };
const sellerA: MembershipActor = { userId: "u-seller-a", role: "seller", branchId: BRANCH_A };

function code(fn: () => unknown) {
  try {
    fn();
  } catch (e) {
    return e instanceof AppError ? e.code : "OTHER";
  }
  return "NONE";
}

describe("canManageUsers()", () => {
  it("admin and branch manager can create; general manager and seller cannot", () => {
    expect(canManageUsers(admin)).toBe(true);
    expect(canManageUsers(managerA)).toBe(true);
    expect(canManageUsers(generalManager)).toBe(false);
    expect(canManageUsers(sellerA)).toBe(false);
  });
});

describe("assertRoleAssignment()", () => {
  it("admin can assign any role; tenant-wide roles drop the branch", () => {
    expect(assertRoleAssignment(admin, { role: "admin", branchId: BRANCH_A })).toEqual({
      role: "admin",
      branchId: null,
    });
    expect(assertRoleAssignment(admin, { role: "general_manager", branchId: null })).toEqual({
      role: "general_manager",
      branchId: null,
    });
    expect(assertRoleAssignment(admin, { role: "seller", branchId: BRANCH_B })).toEqual({
      role: "seller",
      branchId: BRANCH_B,
    });
  });

  it("admin must provide a branch for branch-scoped roles (field error)", () => {
    expect(code(() => assertRoleAssignment(admin, { role: "seller", branchId: null }))).toBe(
      "VALIDATION",
    );
    expect(code(() => assertRoleAssignment(admin, { role: "branch_manager", branchId: "" }))).toBe(
      "VALIDATION",
    );
  });

  it("branch manager cannot create an admin (or any non-seller role)", () => {
    expect(code(() => assertRoleAssignment(managerA, { role: "admin", branchId: null }))).toBe(
      "FORBIDDEN",
    );
    expect(
      code(() => assertRoleAssignment(managerA, { role: "branch_manager", branchId: BRANCH_A })),
    ).toBe("FORBIDDEN");
  });

  it("branch manager can only assign sellers pinned to their own branch", () => {
    expect(assertRoleAssignment(managerA, { role: "seller", branchId: BRANCH_A })).toEqual({
      role: "seller",
      branchId: BRANCH_A,
    });
    // Missing branch is pinned to the manager's branch.
    expect(assertRoleAssignment(managerA, { role: "seller", branchId: null })).toEqual({
      role: "seller",
      branchId: BRANCH_A,
    });
    expect(code(() => assertRoleAssignment(managerA, { role: "seller", branchId: BRANCH_B }))).toBe(
      "FORBIDDEN",
    );
  });

  it("branch manager without a branch and roles without permission are forbidden", () => {
    const orphan: MembershipActor = { userId: "x", role: "branch_manager", branchId: null };
    expect(code(() => assertRoleAssignment(orphan, { role: "seller", branchId: null }))).toBe(
      "FORBIDDEN",
    );
    expect(
      code(() => assertRoleAssignment(generalManager, { role: "seller", branchId: BRANCH_A })),
    ).toBe("FORBIDDEN");
    expect(code(() => assertRoleAssignment(sellerA, { role: "seller", branchId: BRANCH_A }))).toBe(
      "FORBIDDEN",
    );
  });
});

describe("canManageMembership()", () => {
  it("admin manages anyone in the tenant except themselves", () => {
    expect(canManageMembership(admin, { userId: "u-x", role: "admin", branchId: null })).toBe(true);
    expect(canManageMembership(admin, { userId: "u-x", role: "seller", branchId: BRANCH_B })).toBe(
      true,
    );
    expect(
      canManageMembership(admin, { userId: admin.userId, role: "admin", branchId: null }),
    ).toBe(false);
  });

  it("admin may act on themselves only when explicitly allowed (password reset)", () => {
    const self = { userId: admin.userId, role: "admin" as const, branchId: null };
    expect(canManageMembership(admin, self, { allowSelf: true })).toBe(true);
    const mgrSelf = {
      userId: managerA.userId,
      role: "branch_manager" as const,
      branchId: BRANCH_A,
    };
    expect(canManageMembership(managerA, mgrSelf, { allowSelf: true })).toBe(false);
  });

  it("branch manager manages only sellers of their own branch", () => {
    expect(
      canManageMembership(managerA, { userId: "s1", role: "seller", branchId: BRANCH_A }),
    ).toBe(true);
    expect(
      canManageMembership(managerA, { userId: "s2", role: "seller", branchId: BRANCH_B }),
    ).toBe(false);
    expect(
      canManageMembership(managerA, { userId: "m2", role: "branch_manager", branchId: BRANCH_A }),
    ).toBe(false);
    expect(canManageMembership(managerA, { userId: "a1", role: "admin", branchId: null })).toBe(
      false,
    );
  });

  it("branch manager cannot edit themselves", () => {
    expect(
      canManageMembership(managerA, {
        userId: managerA.userId,
        role: "branch_manager",
        branchId: BRANCH_A,
      }),
    ).toBe(false);
    expect(
      code(() =>
        assertCanManageMembership(managerA, {
          userId: managerA.userId,
          role: "branch_manager",
          branchId: BRANCH_A,
        }),
      ),
    ).toBe("BUSINESS_RULE");
  });

  it("general manager and seller cannot manage memberships", () => {
    const target = { userId: "s1", role: "seller" as const, branchId: BRANCH_A };
    expect(canManageMembership(generalManager, target)).toBe(false);
    expect(canManageMembership(sellerA, target)).toBe(false);
    expect(code(() => assertCanManageMembership(generalManager, target))).toBe("FORBIDDEN");
  });
});

describe("assignableRoles()", () => {
  it("admin gets every role, branch manager only seller, others nothing", () => {
    expect(assignableRoles(admin, ROLES)).toEqual([...ROLES]);
    expect(assignableRoles(managerA, ROLES)).toEqual(["seller"]);
    expect(assignableRoles(generalManager, ROLES)).toEqual([]);
  });
});

describe("wouldRemoveLastActiveAdmin()", () => {
  const activeAdmin = { role: "admin" as const, isActive: true };

  it("blocks demoting or deactivating the only active admin", () => {
    expect(
      wouldRemoveLastActiveAdmin({
        current: activeAdmin,
        next: { role: "seller", isActive: true },
        activeAdminCount: 1,
      }),
    ).toBe(true);
    expect(
      wouldRemoveLastActiveAdmin({
        current: activeAdmin,
        next: { role: "admin", isActive: false },
        activeAdminCount: 1,
      }),
    ).toBe(true);
  });

  it("allows the change when another active admin exists", () => {
    expect(
      wouldRemoveLastActiveAdmin({
        current: activeAdmin,
        next: { role: "general_manager", isActive: true },
        activeAdminCount: 2,
      }),
    ).toBe(false);
  });

  it("ignores non-admins, inactive admins and no-op changes", () => {
    expect(
      wouldRemoveLastActiveAdmin({
        current: { role: "seller", isActive: true },
        next: { role: "seller", isActive: false },
        activeAdminCount: 0,
      }),
    ).toBe(false);
    expect(
      wouldRemoveLastActiveAdmin({
        current: { role: "admin", isActive: false },
        next: { role: "seller", isActive: false },
        activeAdminCount: 1,
      }),
    ).toBe(false);
    expect(
      wouldRemoveLastActiveAdmin({
        current: activeAdmin,
        next: { role: "admin", isActive: true },
        activeAdminCount: 1,
      }),
    ).toBe(false);
  });
});

describe("visibleRoles()", () => {
  it("tenant-wide roles see every role; a branch manager only branch-scoped roles", () => {
    expect(visibleRoles(admin, ROLES)).toEqual([...ROLES]);
    expect(visibleRoles(generalManager, ROLES)).toEqual([...ROLES]);
    expect(visibleRoles(managerA, ROLES)).toEqual(["branch_manager", "seller"]);
  });
});

describe("branch manager limited to their own branch", () => {
  it("cannot manage sellers of another branch nor move a seller out of their branch", () => {
    const sellerB = { userId: "u-seller-b", role: "seller" as const, branchId: BRANCH_B };
    expect(canManageMembership(managerA, sellerB)).toBe(false);
    expect(code(() => assertCanManageMembership(managerA, sellerB))).toBe("FORBIDDEN");
    expect(code(() => assertRoleAssignment(managerA, { role: "seller", branchId: BRANCH_B }))).toBe(
      "FORBIDDEN",
    );
  });
});

describe("canSetMembershipActive() — only admin and supervisor remove people", () => {
  const sellerTarget = { userId: "s1", role: "seller", branchId: BRANCH_A } as const;

  it("admin deactivates anyone but themselves", () => {
    expect(canSetMembershipActive(admin, sellerTarget)).toBe(true);
    expect(canSetMembershipActive(admin, { userId: "a2", role: "admin", branchId: null })).toBe(
      true,
    );
    expect(
      canSetMembershipActive(admin, { userId: admin.userId, role: "admin", branchId: null }),
    ).toBe(false);
  });

  it("supervisor deactivates lower roles only (never admins or other supervisors)", () => {
    expect(canSetMembershipActive(generalManager, sellerTarget)).toBe(true);
    expect(
      canSetMembershipActive(generalManager, {
        userId: "m1",
        role: "branch_manager",
        branchId: BRANCH_A,
      }),
    ).toBe(true);
    expect(
      canSetMembershipActive(generalManager, {
        userId: "g2",
        role: "general_manager",
        branchId: null,
      }),
    ).toBe(false);
    expect(
      canSetMembershipActive(generalManager, { userId: "a1", role: "admin", branchId: null }),
    ).toBe(false);
  });

  it("branch manager can edit their sellers but never deactivate them", () => {
    expect(canManageMembership(managerA, sellerTarget)).toBe(true);
    expect(canSetMembershipActive(managerA, sellerTarget)).toBe(false);
    expect(canSetMembershipActive(sellerA, sellerTarget)).toBe(false);
  });
});
