import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import { prospects } from "@/db/schema/prospects";
import { AppError } from "@/lib/errors/app-error";

import {
  assertCanAccessRecord,
  canAccessBranch,
  canAccessRecord,
  getDataScope,
  memberCoversBranch,
  resolveBranchFilter,
  scopeCondition,
} from "../scope";

const T1 = "11111111-1111-4111-8111-111111111111";
const T2 = "22222222-2222-4222-8222-222222222222";
const B1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const admin = { tenantId: T1, userId: "u-admin", role: "admin" as const, branchId: null };
const gm = { tenantId: T1, userId: "u-gm", role: "general_manager" as const, branchId: null };
const bm = { tenantId: T1, userId: "u-bm", role: "branch_manager" as const, branchId: B1 };
const seller = { tenantId: T1, userId: "u-seller", role: "seller" as const, branchId: B1 };

describe("getDataScope()", () => {
  it("admin and general manager see the whole tenant", () => {
    expect(getDataScope(admin)).toEqual({ kind: "tenant", tenantId: T1 });
    expect(getDataScope(gm)).toEqual({ kind: "tenant", tenantId: T1 });
  });
  it("branch manager is pinned to their branch", () => {
    expect(getDataScope(bm)).toEqual({ kind: "branch", tenantId: T1, branchId: B1 });
  });
  it("seller sees only own assignments", () => {
    expect(getDataScope(seller)).toEqual({
      kind: "own",
      tenantId: T1,
      branchId: B1,
      userId: "u-seller",
    });
  });
  it("branch manager without branch is rejected", () => {
    expect(() => getDataScope({ ...bm, branchId: null })).toThrowError(AppError);
  });
});

describe("canAccessRecord()", () => {
  const row = { tenantId: T1, branchId: B1, assignedUserId: "u-seller" };
  it("never crosses tenants, even for admins", () => {
    expect(canAccessRecord(admin, { ...row, tenantId: T2 })).toBe(false);
    expect(canAccessRecord(gm, { ...row, tenantId: T2 })).toBe(false);
    expect(canAccessRecord(bm, { ...row, tenantId: T2 })).toBe(false);
    expect(canAccessRecord(seller, { ...row, tenantId: T2 })).toBe(false);
  });
  it("branch manager cannot see other branches", () => {
    expect(canAccessRecord(bm, row)).toBe(true);
    expect(canAccessRecord(bm, { ...row, branchId: B2 })).toBe(false);
  });
  it("seller cannot see other sellers' prospects, even in the same branch", () => {
    expect(canAccessRecord(seller, row)).toBe(true);
    expect(canAccessRecord(seller, { ...row, assignedUserId: "u-other" })).toBe(false);
    expect(canAccessRecord(seller, { ...row, assignedUserId: null })).toBe(false);
  });
  it("assertCanAccessRecord reports NOT_FOUND to avoid leaking existence", () => {
    try {
      assertCanAccessRecord(seller, { ...row, assignedUserId: "u-other" }, "Prospecto");
      throw new Error("should have thrown");
    } catch (e) {
      expect((e as AppError).code).toBe("NOT_FOUND");
    }
  });
});

describe("branch helpers", () => {
  it("canAccessBranch respects scope", () => {
    expect(canAccessBranch(admin, B2)).toBe(true);
    expect(canAccessBranch(bm, B1)).toBe(true);
    expect(canAccessBranch(bm, B2)).toBe(false);
    expect(canAccessBranch(seller, B2)).toBe(false);
  });
  it("resolveBranchFilter never widens scope", () => {
    expect(resolveBranchFilter(admin, B2)).toBe(B2);
    expect(resolveBranchFilter(admin, null)).toBeNull();
    expect(resolveBranchFilter(bm, B2)).toBe(B1);
    expect(resolveBranchFilter(seller, B2)).toBe(B1);
  });
});

describe("memberCoversBranch()", () => {
  it("tenant-wide roles cover every branch, even a request without one", () => {
    expect(memberCoversBranch({ role: "admin", branchId: null }, "b1")).toBe(true);
    expect(memberCoversBranch({ role: "general_manager", branchId: null }, null)).toBe(true);
  });

  it("a branch manager only covers their own branch", () => {
    expect(memberCoversBranch({ role: "branch_manager", branchId: "b1" }, "b1")).toBe(true);
    expect(memberCoversBranch({ role: "branch_manager", branchId: "b1" }, "b2")).toBe(false);
    expect(memberCoversBranch({ role: "branch_manager", branchId: "b1" }, null)).toBe(false);
  });

  it("a branch manager without a branch covers nothing", () => {
    expect(memberCoversBranch({ role: "branch_manager", branchId: null }, null)).toBe(false);
    expect(memberCoversBranch({ role: "branch_manager", branchId: null }, "b1")).toBe(false);
  });
});

describe("scopeCondition()", () => {
  const cols = {
    tenantId: prospects.tenantId,
    branchId: prospects.branchId,
    assignedUserId: prospects.assignedUserId,
    deletedAt: prospects.deletedAt,
  };
  const dialect = new PgDialect({ casing: "snake_case" });
  const render = (actor: Parameters<typeof scopeCondition>[0]) =>
    dialect.sqlToQuery(scopeCondition(actor, cols)).sql;
  it("always includes the tenant filter and soft-delete guard", () => {
    for (const a of [admin, gm, bm, seller]) {
      const s = render(a);
      expect(s).toContain("tenant_id");
      expect(s).toContain("deleted_at");
    }
  });
  it("branch manager filters by branch and seller by assignment", () => {
    expect(render(bm)).toContain("branch_id");
    expect(render(seller)).toContain("assigned_user_id");
    expect(render(admin)).not.toContain("assigned_user_id");
    expect(render(admin)).not.toContain("branch_id");
  });
});
