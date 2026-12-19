import { expect, it } from "vitest";

import { productQuoteText } from "../quote-text";

const moto = {
  name: "Urbana 150",
  brand: "Italika",
  model: "FT-150",
  year: 2026,
  description: null,
};

it("writes the quote and leaves out what the product doesn't have", () => {
  expect(productQuoteText(moto, "$24,999", "Motos Demo")).toBe(
    "Hola, te comparto la información de la Italika Urbana 150 · FT-150 2026:\n\nPrecio de contado: $24,999\n\nMotos Demo",
  );
  expect(productQuoteText({ ...moto, year: null }, "—", "Motos Demo")).not.toContain("Precio");
});
