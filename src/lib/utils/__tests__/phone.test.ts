import { describe, expect, it } from "vitest";

import { buildWhatsAppLink } from "@/lib/integrations/whatsapp/link";

import { countPhoneDigits, formatPhone, isValidPhone, normalizePhone, telHref } from "../phone";

describe("normalizePhone()", () => {
  it("keeps digits only and the last 10 (national number)", () => {
    expect(normalizePhone("272-123-4567")).toBe("2721234567");
    expect(normalizePhone("+52 (272) 123 4567")).toBe("2721234567");
    expect(normalizePhone("52 1 272 123 4567")).toBe("2721234567");
    expect(normalizePhone("2721234567")).toBe("2721234567");
  });

  it("returns null without digits", () => {
    expect(normalizePhone("")).toBeNull();
    expect(normalizePhone(null)).toBeNull();
    expect(normalizePhone(" - ")).toBeNull();
  });

  it("accepts 10 digits with or without Mexican prefixes", () => {
    for (const phone of [
      "2721234567",
      "272-123-4567",
      "(272) 123 4567",
      "+52 272 123 4567",
      "+52 1 272 123 4567",
      "052 272 123 4567",
      "01 272 123 4567",
      "044 272 123 4567",
      "045 272 123 4567",
    ]) {
      expect(isValidPhone(phone), phone).toBe(true);
      expect(normalizePhone(phone), phone).toBe("2721234567");
    }
  });

  it("rejects numbers that could dodge the duplicate check", () => {
    for (const phone of ["27212345671", "927212345677", "+1 272 123 4567", "272123456", ""]) {
      expect(isValidPhone(phone), phone).toBe(false);
    }
  });

  it("counts digits", () => {
    expect(countPhoneDigits("+52 (272) 123")).toBe(8);
  });
});

describe("formatPhone() and links", () => {
  it("groups by area code, whatever prefix was typed", () => {
    expect(formatPhone("5555550103")).toBe("55 5555 0103");
    expect(formatPhone("+52 1 55-5555-0103")).toBe("55 5555 0103");
    expect(formatPhone("2721234567")).toBe("272 123 4567");
  });

  it("leaves a number it doesn't understand untouched", () => {
    expect(formatPhone("12345")).toBe("12345");
  });

  it("dials and opens WhatsApp with the country code", () => {
    expect(telHref("0445555550103")).toBe("tel:+525555550103");
    expect(buildWhatsAppLink("0445555550103")).toBe("https://wa.me/525555550103");
    expect(buildWhatsAppLink("+52 1 5555550103")).toBe("https://wa.me/525555550103");
  });
});
