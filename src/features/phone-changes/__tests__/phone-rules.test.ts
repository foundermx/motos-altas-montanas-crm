import { describe, expect, it } from "vitest";

import { ROLES } from "@/lib/permissions/roles";

import { requestPhoneChangeSchema } from "../schemas/phone-change-schema";
import {
  canSetOwnPhoneDirectly,
  phoneChangeNoticeKey,
  resolvedPhoneChangeNotice,
  samePhone,
} from "../services/phone-rules";

describe("who changes their own WhatsApp without asking", () => {
  it("everyone but sellers, always", () => {
    for (const role of ROLES) {
      expect(canSetOwnPhoneDirectly({ role }, "2711234567")).toBe(role !== "seller");
    }
  });

  it("a seller only while they have none (captured once)", () => {
    expect(canSetOwnPhoneDirectly({ role: "seller" }, null)).toBe(true);
    expect(canSetOwnPhoneDirectly({ role: "seller" }, "")).toBe(true);
    expect(canSetOwnPhoneDirectly({ role: "seller" }, " - ")).toBe(true);
    expect(canSetOwnPhoneDirectly({ role: "seller" }, "271 123 4567")).toBe(false);
  });
});

describe("samePhone", () => {
  it("compares the national number, however it was typed", () => {
    expect(samePhone("+52 271 123 4567", "2711234567")).toBe(true);
    expect(samePhone("271-123-4567", "271 123 4568")).toBe(false);
    expect(samePhone(null, "")).toBe(true);
  });
});

describe("requestPhoneChangeSchema", () => {
  it("requires a valid 10-digit number, with or without +52", () => {
    expect(requestPhoneChangeSchema.safeParse({ requestedPhone: "+52 271 123 4567" }).success).toBe(
      true,
    );
    expect(requestPhoneChangeSchema.safeParse({ requestedPhone: "" }).success).toBe(false);
    expect(requestPhoneChangeSchema.safeParse({ requestedPhone: "12345" }).success).toBe(false);
  });

  it("keeps an empty reason as null", () => {
    const parsed = requestPhoneChangeSchema.parse({ requestedPhone: "2711234567", reason: "  " });
    expect(parsed.reason).toBeNull();
  });
});

describe("approvers' notice once decided", () => {
  it("names who decided and the outcome, tied to the request", () => {
    expect(phoneChangeNoticeKey("abc")).toBe("phone-change:abc");
    const approved = resolvedPhoneChangeNotice({
      requesterName: "Ana",
      deciderName: "Rafa",
      approved: true,
      requestedPhone: "2711234567",
    });
    expect(approved.title).toBe("Cambio de WhatsApp de Ana aprobado por Rafa");
    expect(approved.body).toContain("2711234567");
    const rejected = resolvedPhoneChangeNotice({
      requesterName: "Ana",
      deciderName: "Rafa",
      approved: false,
      requestedPhone: "2711234567",
    });
    expect(rejected.title).toBe("Cambio de WhatsApp de Ana rechazado por Rafa");
  });

  it("fits the 160-character title column", () => {
    const { title } = resolvedPhoneChangeNotice({
      requesterName: "A".repeat(150),
      deciderName: "B",
      approved: true,
      requestedPhone: "2711234567",
    });
    expect(title.length).toBe(160);
  });
});
