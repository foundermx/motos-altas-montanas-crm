import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { buildTemplatePayload, toWhatsAppRecipient } from "../meta-cloud-provider";

describe("Meta Cloud API payload", () => {
  it("prefixes the country code to 10-digit numbers", () => {
    expect(toWhatsAppRecipient("272 123 4567", "52")).toBe("522721234567");
    expect(toWhatsAppRecipient("+52 1 272 123 4567", "52")).toBe("5212721234567");
    expect(toWhatsAppRecipient("123", "52")).toBeNull();
  });

  it("builds a template message with body params and URL button", () => {
    const p = buildTemplatePayload(
      {
        to: "x",
        text: "",
        templateId: "t",
        bodyParams: ["Luis", "2"],
        buttonUrlSuffix: "follow-ups",
      },
      "522721234567",
      "es_MX",
    );
    expect(p).toMatchObject({
      messaging_product: "whatsapp",
      to: "522721234567",
      type: "template",
      template: { name: "t", language: { code: "es_MX" } },
    });
    expect(p.template.components).toHaveLength(2);
  });
});
