import { describe, expect, it } from "vitest";

import {
  conversionBlocker,
  CONVERT_NEEDS_SELLER,
  isConversion,
  isReopening,
  stageConversionBlocker,
} from "../convert-rules";

describe("conversionBlocker()", () => {
  it("asks for the down payment and the forma de pago", () => {
    expect(conversionBlocker({ hasDownPayment: false, paymentInstrument: null })).toBe(
      "Para convertir el prospecto registra el enganche y la forma de pago",
    );
    expect(conversionBlocker({ hasDownPayment: true, paymentInstrument: null })).toBe(
      "Para convertir el prospecto registra la forma de pago",
    );
    expect(conversionBlocker({ hasDownPayment: false, paymentInstrument: "card" })).toBe(
      "Para convertir el prospecto registra el enganche",
    );
  });

  it("lets a lead with both convert", () => {
    expect(conversionBlocker({ hasDownPayment: true, paymentInstrument: "cash" })).toBeNull();
  });
});

describe("stageConversionBlocker()", () => {
  const sale = { hasDownPayment: true, paymentInstrument: "cash" } as const;

  it("a lead without a seller cannot become a sale: nobody would be credited", () => {
    expect(stageConversionBlocker({ ...sale, assignedUserId: null })).toBe(CONVERT_NEEDS_SELLER);
    expect(stageConversionBlocker({ ...sale, assignedUserId: "u1" })).toBeNull();
  });

  it("asks for the missing sale data first", () => {
    expect(
      stageConversionBlocker({
        hasDownPayment: false,
        paymentInstrument: null,
        assignedUserId: null,
      }),
    ).toMatch(/enganche/);
  });
});

describe("isConversion() / isReopening()", () => {
  it("entering Convertido converts; moving inside it does not", () => {
    expect(isConversion("interested", "converted")).toBe(true);
    expect(isConversion("converted", "converted")).toBe(false);
  });

  it("leaving Convertido reopens the sale", () => {
    expect(isReopening("converted", "follow_up")).toBe(true);
    expect(isReopening("converted", "converted")).toBe(false);
    expect(isReopening("new", "contacted")).toBe(false);
  });
});
