import { describe, expect, it } from "vitest";

import { AppError } from "@/lib/errors/app-error";

import { assertCan, can } from "../can";
import { PERMISSIONS, ROLE_PERMISSIONS } from "../permissions";
import { ROLES } from "../roles";

describe("can()", () => {
  it("admin holds every permission", () => {
    for (const p of PERMISSIONS) expect(can({ role: "admin" }, p)).toBe(true);
  });

  it("general manager cannot manage tenant configuration", () => {
    expect(can({ role: "general_manager" }, "tenant:settings")).toBe(false);
    expect(can({ role: "general_manager" }, "users:manage")).toBe(false);
    expect(can({ role: "general_manager" }, "catalogs:manage")).toBe(false);
    expect(can({ role: "general_manager" }, "branches:create")).toBe(false);
  });

  it("supervisor (general manager) manages the moto catalog, deactivates users and authorizes exceptions", () => {
    expect(can({ role: "general_manager" }, "products:manage")).toBe(true);
    expect(can({ role: "general_manager" }, "users:set_active")).toBe(true);
    expect(can({ role: "general_manager" }, "prospects:authorize_exception")).toBe(true);
  });

  it("only admin and supervisor deactivate users; branch managers only add sellers", () => {
    for (const role of ROLES) {
      const allowed = role === "admin" || role === "general_manager";
      expect(can({ role }, "users:set_active")).toBe(allowed);
    }
    expect(can({ role: "branch_manager" }, "users:manage_branch_sellers")).toBe(true);
  });

  it("only the admin dismisses users", () => {
    for (const role of ROLES) expect(can({ role }, "users:remove")).toBe(role === "admin");
  });

  it("everyone but sellers manages the moto catalog", () => {
    for (const role of ROLES) {
      expect(can({ role }, "products:manage")).toBe(role !== "seller");
    }
  });

  it("only admins and managers delete interactions; sellers never", () => {
    for (const role of ROLES) {
      expect(can({ role }, "interactions:delete")).toBe(role !== "seller");
    }
  });

  it("everyone but sellers authorizes exceptions (branch managers within their branch)", () => {
    for (const role of ROLES) {
      expect(can({ role }, "prospects:authorize_exception")).toBe(role !== "seller");
    }
  });

  it("everyone but sellers changes their own WhatsApp and approves phone changes", () => {
    for (const role of ROLES) {
      expect(can({ role }, "profile:change_phone")).toBe(role !== "seller");
      expect(can({ role }, "users:approve_phone_change")).toBe(role !== "seller");
    }
  });

  it("only sellers are subject to the overdue follow-ups block", () => {
    for (const role of ROLES) {
      expect(can({ role }, "prospects:bypass_overdue_block")).toBe(role !== "seller");
    }
  });

  it("sellers never delete prospects; managers do", () => {
    expect(can({ role: "seller" }, "prospects:delete")).toBe(false);
    expect(can({ role: "branch_manager" }, "prospects:delete")).toBe(true);
    expect(can({ role: "general_manager" }, "prospects:delete")).toBe(true);
  });

  it("only managers and admins take a sale out of Convertido", () => {
    expect(can({ role: "seller" }, "prospects:reopen_converted")).toBe(false);
    expect(can({ role: "branch_manager" }, "prospects:reopen_converted")).toBe(true);
    expect(can({ role: "general_manager" }, "prospects:reopen_converted")).toBe(true);
    expect(can({ role: "admin" }, "prospects:reopen_converted")).toBe(true);
  });

  it("managers and admins cancel any lead they can see; sellers only their own", () => {
    expect(can({ role: "seller" }, "prospects:cancel_any")).toBe(false);
    expect(can({ role: "branch_manager" }, "prospects:cancel_any")).toBe(true);
    expect(can({ role: "general_manager" }, "prospects:cancel_any")).toBe(true);
    expect(can({ role: "admin" }, "prospects:cancel_any")).toBe(true);
  });

  it("general manager has tenant-wide commercial access", () => {
    expect(can({ role: "general_manager" }, "prospects:view")).toBe(true);
    expect(can({ role: "general_manager" }, "prospects:transfer_branch")).toBe(true);
    expect(can({ role: "general_manager" }, "dashboard:compare_branches")).toBe(true);
  });

  it("branch manager cannot compare branches or transfer prospects across branches", () => {
    expect(can({ role: "branch_manager" }, "dashboard:compare_branches")).toBe(false);
    expect(can({ role: "branch_manager" }, "prospects:transfer_branch")).toBe(false);
    expect(can({ role: "branch_manager" }, "users:manage")).toBe(false);
    expect(can({ role: "branch_manager" }, "users:manage_branch_sellers")).toBe(true);
  });

  it("seller has only self-service permissions", () => {
    const seller = { role: "seller" } as const;
    expect(can(seller, "prospects:create")).toBe(true);
    expect(can(seller, "prospects:update")).toBe(true);
    expect(can(seller, "prospects:delete")).toBe(false);
    expect(can(seller, "prospects:assign")).toBe(false);
    expect(can(seller, "users:view")).toBe(false);
    expect(can(seller, "branches:view")).toBe(false);
    expect(can(seller, "activity_log:view")).toBe(false);
  });

  it("only admin and general manager can export the activity log", () => {
    for (const role of ROLES) {
      const allowed = role === "admin" || role === "general_manager";
      expect(can({ role }, "activity_log:export")).toBe(allowed);
    }
  });

  it("only admin and general manager can export the filtered lists", () => {
    for (const perm of [
      "prospects:export",
      "users:export",
      "products:export",
      "follow_ups:export",
    ] as const) {
      expect(can({ role: "admin" }, perm)).toBe(true);
      expect(can({ role: "general_manager" }, perm)).toBe(true);
      expect(can({ role: "branch_manager" }, perm)).toBe(false);
      expect(can({ role: "seller" }, perm)).toBe(false);
    }
  });

  it("every role maps only to known permissions", () => {
    for (const role of ROLES) {
      for (const p of ROLE_PERMISSIONS[role]) expect(PERMISSIONS).toContain(p);
    }
  });

  it("assertCan throws FORBIDDEN", () => {
    expect(() => assertCan({ role: "seller" }, "users:manage")).toThrowError(AppError);
    try {
      assertCan({ role: "seller" }, "users:manage");
    } catch (e) {
      expect((e as AppError).code).toBe("FORBIDDEN");
    }
  });
});
