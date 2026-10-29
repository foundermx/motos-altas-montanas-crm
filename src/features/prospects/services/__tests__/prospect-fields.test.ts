import { describe, expect, it } from "vitest";

import { createProspectSchema } from "../../schemas/prospect-schema";
import { commercialColumns } from "../prospect-fields";

const BASE = {
  firstName: "Ana",
  phone: "55 1234 5678",
  email: "ana@example.com",
  sourceId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  products: [{ productId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", quantity: 1 }],
};

const columns = (input: object) =>
  commercialColumns(createProspectSchema.parse({ ...BASE, ...input }));

describe("commercialColumns() — payment instrument", () => {
  it("financed is always card, even if cash was sent", () => {
    expect(
      columns({
        paymentMethod: "financed",
        paymentInstrument: "cash",
        financingCompanyId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        creditStatus: "pending",
      }).paymentInstrument,
    ).toBe("card");
  });

  it("cash keeps the chosen instrument; no method clears it", () => {
    expect(columns({ paymentMethod: "cash", paymentInstrument: "cash" }).paymentInstrument).toBe(
      "cash",
    );
    expect(columns({ paymentInstrument: "card" }).paymentInstrument).toBeNull();
  });
});
