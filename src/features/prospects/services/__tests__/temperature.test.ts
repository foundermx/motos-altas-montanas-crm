import { describe, expect, it } from "vitest";

import {
  conversionError,
  forcedTemperature,
  suggestTemperature,
  temperatureAfterCreditChange,
  temperatureIssues,
} from "../temperature";

const WARM = {
  email: "a@b.mx",
  productId: "p1",
  expectedPurchaseDate: "2026-11-20",
  paymentMethod: "cash" as const,
};

describe("temperatureIssues()", () => {
  it("cold never requires anything", () => {
    expect(temperatureIssues("cold", {})).toEqual([]);
  });

  it("warm requires email, product, purchase date and payment method", () => {
    expect(temperatureIssues("warm", {}).map((i) => i.field)).toEqual([
      "email",
      "productId",
      "expectedPurchaseDate",
      "paymentMethod",
    ]);
    expect(temperatureIssues("warm", WARM)).toEqual([]);
  });

  it("financed requires financing company and credit status", () => {
    const fields = temperatureIssues("warm", { ...WARM, paymentMethod: "financed" }).map(
      (i) => i.field,
    );
    expect(fields).toEqual(["financingCompanyId", "creditStatus"]);
  });

  it("hot requires an approved credit or a down payment", () => {
    expect(temperatureIssues("hot", WARM).map((i) => i.field)).toEqual(["hasDownPayment"]);
    expect(temperatureIssues("hot", { ...WARM, hasDownPayment: true })).toEqual([]);
    const financed = {
      ...WARM,
      paymentMethod: "financed" as const,
      financingCompanyId: "f1",
    };
    expect(
      temperatureIssues("hot", { ...financed, creditStatus: "pending" }).map((i) => i.field),
    ).toEqual(["creditStatus"]);
    expect(temperatureIssues("hot", { ...financed, creditStatus: "approved" })).toEqual([]);
  });

  it("an approved credit does not count for a cash purchase", () => {
    expect(
      temperatureIssues("hot", { ...WARM, creditStatus: "approved" }).map((i) => i.field),
    ).toEqual(["hasDownPayment"]);
    expect(suggestTemperature({ ...WARM, creditStatus: "approved" })).toBe("warm");
  });
});

describe("suggestTemperature()", () => {
  it("suggests the highest level the data supports", () => {
    expect(suggestTemperature({ productId: "p1" })).toBe("cold");
    expect(suggestTemperature(WARM)).toBe("warm");
    expect(suggestTemperature({ ...WARM, hasDownPayment: true })).toBe("hot");
    expect(
      suggestTemperature({
        ...WARM,
        paymentMethod: "financed",
        financingCompanyId: "f1",
        creditStatus: "rejected",
      }),
    ).toBe("warm");
  });
});

describe("forcedTemperature()", () => {
  it("an approved financed credit forces hot; anything else leaves it to the seller", () => {
    expect(forcedTemperature({ paymentMethod: "financed", creditStatus: "approved" })).toBe("hot");
    expect(forcedTemperature({ paymentMethod: "financed", creditStatus: "pending" })).toBeNull();
    expect(forcedTemperature({ paymentMethod: "cash", creditStatus: "approved" })).toBeNull();
    expect(forcedTemperature({})).toBeNull();
  });
});

describe("temperatureAfterCreditChange()", () => {
  const financed = { ...WARM, paymentMethod: "financed" as const, financingCompanyId: "f1" };

  it("approving the credit raises the lead to hot", () => {
    expect(temperatureAfterCreditChange("warm", { ...financed, creditStatus: "approved" })).toBe(
      "hot",
    );
    expect(
      temperatureAfterCreditChange("hot", { ...financed, creditStatus: "approved" }),
    ).toBeNull();
  });

  it("losing the approval drops hot to what the data supports", () => {
    expect(temperatureAfterCreditChange("hot", { ...financed, creditStatus: "pending" })).toBe(
      "warm",
    );
    expect(temperatureAfterCreditChange("hot", { ...financed, creditStatus: "rejected" })).toBe(
      "warm",
    );
    expect(temperatureAfterCreditChange("hot", { ...financed, creditStatus: null })).toBe("cold");
    expect(temperatureAfterCreditChange("hot", { ...WARM, creditStatus: "approved" })).toBe("warm");
  });

  it("keeps hot backed by a down payment and never touches lower temperatures", () => {
    expect(
      temperatureAfterCreditChange("hot", {
        ...financed,
        creditStatus: "pending",
        hasDownPayment: true,
      }),
    ).toBeNull();
    expect(
      temperatureAfterCreditChange("warm", { ...financed, creditStatus: "rejected" }),
    ).toBeNull();
    expect(
      temperatureAfterCreditChange("cold", { ...financed, creditStatus: "pending" }),
    ).toBeNull();
  });
});

describe("conversionError()", () => {
  it("a cold lead with only basic data cannot convert", () => {
    expect(conversionError({ email: "a@b.mx" })).toBe(
      "Para convertir el prospecto falta: moto de interés, fecha estimada de compra, método de pago, enganche / apartado",
    );
  });

  it("cash needs the down payment and the forma de pago", () => {
    expect(conversionError({ ...WARM, hasDownPayment: true })).toBe(
      "Para convertir el prospecto falta: forma de pago",
    );
    expect(
      conversionError({ ...WARM, hasDownPayment: true, paymentInstrument: "cash" }),
    ).toBeNull();
  });

  it("financed converts with an approved credit, without down payment", () => {
    const financed = { ...WARM, paymentMethod: "financed" as const, financingCompanyId: "f1" };
    expect(conversionError({ ...financed, creditStatus: "pending" })).toBe(
      "Para convertir el prospecto falta: crédito aprobado o enganche",
    );
    expect(conversionError({ ...financed, creditStatus: "approved" })).toBeNull();
  });
});
