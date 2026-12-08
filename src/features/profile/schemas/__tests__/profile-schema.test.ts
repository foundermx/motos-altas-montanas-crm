import { describe, expect, it } from "vitest";

import {
  changePasswordFormSchema,
  changePasswordSchema,
  updateProfileSchema,
} from "../profile-schema";

describe("updateProfileSchema", () => {
  it("trims the name and rejects empty values", () => {
    expect(updateProfileSchema.parse({ name: "  Ana  " })).toEqual({ name: "Ana" });
    expect(updateProfileSchema.safeParse({ name: "   " }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ name: "a".repeat(121) }).success).toBe(false);
  });

  it("keeps a valid WhatsApp number, clears an empty one and rejects letters", () => {
    expect(updateProfileSchema.parse({ name: "Ana", whatsappPhone: " 271 123 4567 " })).toEqual({
      name: "Ana",
      whatsappPhone: "271 123 4567",
    });
    expect(updateProfileSchema.parse({ name: "Ana", whatsappPhone: "" }).whatsappPhone).toBeNull();
    expect(updateProfileSchema.safeParse({ name: "Ana", whatsappPhone: "abc" }).success).toBe(
      false,
    );
  });
});

describe("changePasswordSchema", () => {
  it("requires the current password and a valid new one", () => {
    expect(
      changePasswordSchema.safeParse({ currentPassword: "", newPassword: "Password123!" }).success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({ currentPassword: "Old12345!", newPassword: "short" })
        .success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({ currentPassword: "Old12345!", newPassword: "New12345!" })
        .success,
    ).toBe(true);
  });

  it("rejects reusing the current password", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "Same12345!",
      newPassword: "Same12345!",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["newPassword"]);
    }
  });
});

describe("changePasswordFormSchema", () => {
  it("requires the confirmation to match", () => {
    const result = changePasswordFormSchema.safeParse({
      currentPassword: "Old12345!",
      newPassword: "New12345!",
      confirm: "Other123!",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["confirm"]);
    }
  });
});
