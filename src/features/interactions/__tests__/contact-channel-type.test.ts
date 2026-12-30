import { describe, expect, it } from "vitest";

import { contactChannelTypeId } from "../components/interaction-type-icon";

const DEFAULTS = [
  { id: "call", label: "Llamada" },
  { id: "msg", label: "Mensaje" },
  { id: "visit", label: "Visita" },
];

describe("contactChannelTypeId", () => {
  it("maps call and WhatsApp taps onto the default catalog", () => {
    expect(contactChannelTypeId(DEFAULTS, "call")).toBe("call");
    expect(contactChannelTypeId(DEFAULTS, "whatsapp")).toBe("msg");
  });

  it("prefers a WhatsApp type over a generic message one", () => {
    const types = [...DEFAULTS, { id: "wa", label: "WhatsApp" }];
    expect(contactChannelTypeId(types, "whatsapp")).toBe("wa");
  });

  it("preselects nothing when no type matches", () => {
    const types = [{ id: "visit", label: "Visita" }];
    expect(contactChannelTypeId(types, "call")).toBeUndefined();
    expect(contactChannelTypeId(types, "whatsapp")).toBeUndefined();
  });
});
