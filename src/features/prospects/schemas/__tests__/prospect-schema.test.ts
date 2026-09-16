import { describe, expect, it } from "vitest";

import {
  assignProspectSchema,
  createProspectSchema,
  deleteProspectSchema,
  PHONE_OR_EMAIL_MESSAGE,
  prospectFormSchema,
  transferProspectBranchSchema,
  updateProspectSchema,
} from "../prospect-schema";

const UUID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const UUID2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("createProspectSchema", () => {
  it("requires phone or email", () => {
    const r = createProspectSchema.safeParse({ firstName: "Ana" });
    expect(r.success).toBe(false);
    if (!r.success) {
      const issue = r.error.issues.find((i) => i.message === PHONE_OR_EMAIL_MESSAGE);
      expect(issue?.path).toEqual(["phone"]);
    }
  });

  it("accepts phone only", () => {
    const r = createProspectSchema.safeParse({ firstName: "Ana", phone: "55 1234 5678" });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.phone).toBe("55 1234 5678");
      expect(r.data.email).toBeUndefined();
      expect(r.data.productIds).toEqual([]);
    }
  });

  it("accepts email only and lowercases it", () => {
    const r = createProspectSchema.safeParse({ firstName: "Ana", email: "ANA@Example.com" });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.email).toBe("ana@example.com");
  });

  it("treats empty strings as missing for the phone/email rule", () => {
    const r = createProspectSchema.safeParse({ firstName: "Ana", phone: "", email: "  " });
    expect(r.success).toBe(false);
  });

  it("normalizes '' selects to null and dedupes product ids", () => {
    const r = createProspectSchema.safeParse({
      firstName: "Ana",
      phone: "5512345678",
      branchId: "",
      assignedUserId: "",
      stageId: "",
      contactMethodId: "",
      sourceId: UUID,
      productIds: [UUID, UUID2, UUID],
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.branchId).toBeNull();
      expect(r.data.assignedUserId).toBeNull();
      expect(r.data.stageId).toBeNull();
      expect(r.data.contactMethodId).toBeNull();
      expect(r.data.sourceId).toBe(UUID);
      expect(r.data.productIds).toEqual([UUID, UUID2]);
    }
  });

  it("rejects invalid ids and phones", () => {
    expect(
      createProspectSchema.safeParse({ firstName: "Ana", phone: "abc", branchId: "x" }).success,
    ).toBe(false);
    expect(
      createProspectSchema.safeParse({ firstName: "Ana", phone: "551234", productIds: ["nope"] })
        .success,
    ).toBe(false);
  });

  it("requires a first name", () => {
    expect(createProspectSchema.safeParse({ firstName: "  ", phone: "5512345678" }).success).toBe(
      false,
    );
  });
});

describe("updateProspectSchema", () => {
  it("requires id and phone-or-email", () => {
    expect(updateProspectSchema.safeParse({ firstName: "Ana", phone: "55" }).success).toBe(false);
    expect(updateProspectSchema.safeParse({ id: UUID, firstName: "Ana" }).success).toBe(false);
    expect(
      updateProspectSchema.safeParse({ id: UUID, firstName: "Ana", email: "a@b.mx" }).success,
    ).toBe(true);
  });
});

describe("assign / transfer / delete schemas", () => {
  it("assign accepts null (sin asignar) and rejects empty string", () => {
    expect(assignProspectSchema.safeParse({ id: UUID, assignedUserId: null }).success).toBe(true);
    expect(assignProspectSchema.safeParse({ id: UUID, assignedUserId: "u1" }).success).toBe(true);
    expect(assignProspectSchema.safeParse({ id: UUID, assignedUserId: "" }).success).toBe(false);
  });
  it("transfer requires a branch and normalizes the optional assignee", () => {
    expect(transferProspectBranchSchema.safeParse({ id: UUID }).success).toBe(false);
    const r = transferProspectBranchSchema.safeParse({
      id: UUID,
      branchId: UUID2,
      assignedUserId: "",
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.assignedUserId).toBeNull();
  });
  it("delete requires a uuid", () => {
    expect(deleteProspectSchema.safeParse({ id: "1" }).success).toBe(false);
    expect(deleteProspectSchema.safeParse({ id: UUID }).success).toBe(true);
  });
});

describe("prospectFormSchema (client)", () => {
  it("mirrors the phone-or-email rule on the phone field", () => {
    const r = prospectFormSchema.safeParse({ firstName: "Ana" });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]?.path).toEqual(["phone"]);
  });
  it("accepts an empty email but rejects a malformed one", () => {
    expect(prospectFormSchema.safeParse({ firstName: "Ana", phone: "55", email: "" }).success).toBe(
      true,
    );
    expect(
      prospectFormSchema.safeParse({ firstName: "Ana", phone: "55", email: "nope" }).success,
    ).toBe(false);
  });
});
