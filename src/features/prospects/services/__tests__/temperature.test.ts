import { describe, expect, it } from "vitest";

import type { CreditStatus, LeadTemperature, PaymentMethod } from "@/db/schema/prospects";

import {
  forcedTemperature,
  isBelowSuggestion,
  suggestTemperature,
  temperatureAfterCreditChange,
  temperatureHelp,
  temperatureIssues,
  temperatureRequiredFields,
  type TemperatureProfile,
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

  it("each message agrees in gender with its field", () => {
    expect(temperatureIssues("warm", { paymentMethod: "financed" }).map((i) => i.message)).toEqual([
      "Correo es requerido para esta temperatura",
      "Moto de interés es requerida para esta temperatura",
      "Fecha estimada de compra es requerida para esta temperatura",
      "Financiera es requerida para esta temperatura",
      "Estatus del crédito es requerido para esta temperatura",
    ]);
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

const LABELS = { cold: { label: "Frío" }, warm: { label: "Tibio" }, hot: { label: "Caliente" } };

describe("temperatureHelp()", () => {
  it("states what each level requires, financed included", () => {
    expect(temperatureHelp(LABELS)).toBe(
      "Frío: solo datos básicos. Tibio: correo, moto de interés, fecha estimada de compra y " +
        "método de pago; si es financiado, también financiera y estatus del crédito. Caliente: " +
        "lo de Tibio más crédito aprobado o enganche. Se sugiere la temperatura que cumplen los " +
        "datos; puedes guardar una menor.",
    );
  });

  it("uses the tenant's names for the levels", () => {
    const custom = { cold: { label: "Bajo" }, warm: { label: "Medio" }, hot: { label: "Alto" } };
    expect(temperatureHelp(custom)).toMatch(/^Bajo: .* Medio: .* Alto: lo de Medio/);
  });
});

/** Every combination of the data the rules look at. */
function* profiles(): Generator<TemperatureProfile> {
  const methods: (PaymentMethod | null)[] = [null, "cash", "financed"];
  const credits: (CreditStatus | null)[] = [null, "pending", "approved", "rejected"];
  for (const email of [null, "a@b.mx"])
    for (const productId of [null, "p1"])
      for (const expectedPurchaseDate of [null, "2026-12-20"])
        for (const paymentMethod of methods)
          for (const financingCompanyId of [null, "f1"])
            for (const creditStatus of credits)
              for (const hasDownPayment of [false, true])
                yield {
                  email,
                  productId,
                  expectedPurchaseDate,
                  paymentMethod,
                  financingCompanyId,
                  creditStatus,
                  hasDownPayment,
                };
}

describe("validation, help and suggestion agree", () => {
  const ABOVE: Record<LeadTemperature, LeadTemperature | null> = {
    cold: "warm",
    warm: "hot",
    hot: null,
  };
  const help = temperatureHelp(LABELS).toLowerCase();
  /** "Financiera es requerida para…" → "financiera"; the hot rule → "crédito aprobado o enganche". */
  const subject = (message: string) =>
    message
      .replace(/ es requerid[ao] para esta temperatura$/, "")
      .replace(/^La temperatura más alta requiere (.*) apartado$/, "$1")
      .toLowerCase();

  it("for every combination of captured data", () => {
    let combinations = 0;
    for (const p of profiles()) {
      combinations++;
      const suggested = suggestTemperature(p);
      // The suggestion is a level the validation accepts, and the next one up is refused.
      expect(temperatureIssues(suggested, p)).toEqual([]);
      const above = ABOVE[suggested];
      if (above) expect(temperatureIssues(above, p).length).toBeGreaterThan(0);
      // Whatever the validation can ask for is spelled out in the help.
      for (const t of ["warm", "hot"] as const) {
        for (const issue of temperatureIssues(t, p)) expect(help).toContain(subject(issue.message));
      }
    }
    expect(combinations).toBe(384);
  });

  it("Tibio financiado sin financiera ni estatus: lo pide la validación, lo dice la ayuda, se sugiere Frío", () => {
    const p = { ...WARM, paymentMethod: "financed" as const };
    expect(temperatureIssues("warm", p).map((i) => i.field)).toEqual([
      "financingCompanyId",
      "creditStatus",
    ]);
    expect(help).toContain("si es financiado, también financiera y estatus del crédito");
    expect(suggestTemperature(p)).toBe("cold");
  });

  it("con enganche se sugiere Caliente, pero una temperatura menor solo se advierte", () => {
    const p = { ...WARM, hasDownPayment: true };
    expect(suggestTemperature(p)).toBe("hot");
    expect(temperatureIssues("cold", p)).toEqual([]);
    expect(isBelowSuggestion("cold", "hot")).toBe(true);
    expect(isBelowSuggestion("hot", "hot")).toBe(false);
    expect(isBelowSuggestion("hot", "warm")).toBe(false);
  });
});

describe("temperatureRequiredFields() — the asterisks follow the same rules", () => {
  it("Frío asks for nothing extra; Tibio and Caliente for the Tibio data", () => {
    expect([...temperatureRequiredFields("cold", {})]).toEqual([]);
    expect([...temperatureRequiredFields("warm", { paymentMethod: "cash" })]).toEqual([
      "email",
      "productId",
      "expectedPurchaseDate",
      "paymentMethod",
    ]);
    expect(temperatureRequiredFields("hot", { paymentMethod: "financed" })).toContain(
      "financingCompanyId",
    );
  });
});
