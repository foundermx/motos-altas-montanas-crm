import { describe, expect, it } from "vitest";

import type { CreditStatus, LeadTemperature, PaymentMethod } from "@/db/schema/prospects";

import {
  CREDIT_APPROVED_REASON,
  CREDIT_LOST_REASON,
  creditRuleTemperatureReason,
  effectiveTemperature,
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
      "Tibio requiere crédito aprobado por la financiera",
    ]);
  });

  it("financed requires financing company and credit status", () => {
    const fields = temperatureIssues("warm", { ...WARM, paymentMethod: "financed" }).map(
      (i) => i.field,
    );
    expect(fields).toEqual(["financingCompanyId", "creditStatus"]);
  });

  it("hot requires a down payment and, if financed, an approved credit", () => {
    expect(temperatureIssues("hot", WARM).map((i) => i.field)).toEqual(["hasDownPayment"]);
    expect(temperatureIssues("hot", { ...WARM, hasDownPayment: true })).toEqual([]);
    const financed = {
      ...WARM,
      paymentMethod: "financed" as const,
      financingCompanyId: "f1",
    };
    const fields = (p: TemperatureProfile) => temperatureIssues("hot", p).map((i) => i.field);
    expect(fields({ ...financed, creditStatus: "pending" })).toEqual([
      "creditStatus",
      "hasDownPayment",
    ]);
    expect(fields({ ...financed, creditStatus: "pending", hasDownPayment: true })).toEqual([
      "creditStatus",
    ]);
    expect(fields({ ...financed, creditStatus: "approved", hasDownPayment: true })).toEqual([]);
  });

  it("client case: credit approved but no down payment yet is Tibio, not Caliente", () => {
    const p = {
      ...WARM,
      paymentMethod: "financed" as const,
      financingCompanyId: "f1",
      creditStatus: "approved" as const,
    };
    expect(temperatureIssues("hot", p).map((i) => i.message)).toEqual([
      "Caliente requiere enganche o apartado",
    ]);
    expect(suggestTemperature(p)).toBe("warm");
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
    ).toBe("cold");
  });
});

describe("effectiveTemperature()", () => {
  it("an approved financed credit lifts Frío to Tibio; anything else keeps the seller's pick", () => {
    const approved = { paymentMethod: "financed" as const, creditStatus: "approved" as const };
    expect(effectiveTemperature("cold", approved)).toBe("warm");
    expect(effectiveTemperature("warm", approved)).toBe("warm");
    expect(effectiveTemperature("hot", approved)).toBe("hot");
    expect(
      effectiveTemperature("cold", { paymentMethod: "financed", creditStatus: "pending" }),
    ).toBe("cold");
    expect(effectiveTemperature("cold", { paymentMethod: "cash", creditStatus: "approved" })).toBe(
      "cold",
    );
    expect(effectiveTemperature("cold", {})).toBe("cold");
  });
});

describe("temperatureAfterCreditChange()", () => {
  const financed = { ...WARM, paymentMethod: "financed" as const, financingCompanyId: "f1" };

  it("approving the credit lifts Frío to Tibio and never to Caliente on its own", () => {
    const approved = { ...financed, creditStatus: "approved" as const };
    expect(temperatureAfterCreditChange("cold", approved)).toBe("warm");
    expect(temperatureAfterCreditChange("warm", approved)).toBeNull();
    expect(temperatureAfterCreditChange("hot", { ...approved, hasDownPayment: true })).toBeNull();
    // A Caliente from the old rule (approved, no down payment) drops to Tibio.
    expect(temperatureAfterCreditChange("hot", approved)).toBe("warm");
  });

  it("losing the approval drops a financed lead to Frío (no Tibio without approval)", () => {
    expect(temperatureAfterCreditChange("hot", { ...financed, creditStatus: "pending" })).toBe(
      "cold",
    );
    expect(temperatureAfterCreditChange("hot", { ...financed, creditStatus: "rejected" })).toBe(
      "cold",
    );
    expect(temperatureAfterCreditChange("warm", { ...financed, creditStatus: "pending" })).toBe(
      "cold",
    );
    expect(temperatureAfterCreditChange("hot", { ...financed, creditStatus: null })).toBe("cold");
    expect(temperatureAfterCreditChange("hot", { ...WARM, creditStatus: "approved" })).toBe("warm");
  });

  it("a down payment alone does not keep a financed lead hot; Frío stays", () => {
    expect(
      temperatureAfterCreditChange("hot", {
        ...financed,
        creditStatus: "pending",
        hasDownPayment: true,
      }),
    ).toBe("cold");
    expect(
      temperatureAfterCreditChange("cold", { ...financed, creditStatus: "pending" }),
    ).toBeNull();
  });
});

const LABELS = { cold: { label: "Frío" }, warm: { label: "Tibio" }, hot: { label: "Caliente" } };

describe("temperatureHelp()", () => {
  it("states the client's rule for each level, financed included", () => {
    expect(temperatureHelp(LABELS)).toBe(
      "Frío: solo datos básicos. Tibio: correo, moto de interés, fecha estimada de compra y " +
        "método de pago; si es financiado, también financiera y crédito aprobado por la " +
        "financiera (ya autorizado, pero aún sin enganche). Caliente: lo de Tibio más enganche o " +
        "apartado (ya tiene el dinero, listo para cerrar). Se sugiere la temperatura que cumplen " +
        "los datos; puedes guardar una menor.",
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
  /** "Financiera es requerida para…" → "financiera"; the hot rules → "enganche o apartado"… */
  const subject = (message: string) =>
    message
      .replace(/ es requerid[ao] para esta temperatura$/, "")
      .replace(/^\S+ requiere /, "")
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
    expect(help).toContain(
      "si es financiado, también financiera y crédito aprobado por la financiera",
    );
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

/**
 * Point 42: the client's rule as a table of cases (método × crédito × enganche × fecha), with every
 * other Tibio datum captured. `min`: what the lead is stored as at least (an approved credit lifts
 * Frío); `max`: the highest level the data allows (the suggestion). Server and form share these
 * functions, so this is the rule the server applies.
 */
describe("temperature table of cases (42)", () => {
  const BASE = { email: "a@b.mx", productId: "p1", financingCompanyId: "f1" };
  type Row = [
    method: PaymentMethod,
    credit: CreditStatus | null,
    downPayment: boolean,
    date: boolean,
    min: LeadTemperature,
    max: LeadTemperature,
  ];
  const CASES: Row[] = [
    // Contado: Tibio with its data, Caliente with the enganche.
    ["cash", null, false, true, "cold", "warm"],
    ["cash", null, true, true, "cold", "hot"],
    ["cash", null, true, false, "cold", "cold"],
    // Financiado sin aprobar (pendiente o rechazado): Frío, con o sin enganche.
    ["financed", "pending", false, true, "cold", "cold"],
    ["financed", "pending", true, true, "cold", "cold"],
    ["financed", "rejected", true, true, "cold", "cold"],
    ["financed", null, true, true, "cold", "cold"],
    // Aprobado: al menos Tibio; Caliente solo con enganche (la fecha sola no basta).
    ["financed", "approved", false, true, "warm", "warm"],
    ["financed", "approved", true, true, "warm", "hot"],
    // Aprobado sin fecha: es Tibio, y Tibio pide la fecha estimada antes de guardar.
    ["financed", "approved", false, false, "warm", "cold"],
  ];

  it.each(CASES)("%s · crédito %s · enganche %s · fecha %s ⇒ mín %s, máx %s", (...row) => {
    const [method, credit, downPayment, date, min, max] = row;
    const p: TemperatureProfile = {
      ...BASE,
      paymentMethod: method,
      creditStatus: credit,
      hasDownPayment: downPayment,
      expectedPurchaseDate: date ? "2027-02-15" : null,
    };
    expect(effectiveTemperature("cold", p)).toBe(min);
    expect(suggestTemperature(p)).toBe(max);
    // Anything above `max` is refused with the reason.
    if (max !== "hot") expect(temperatureIssues("hot", p).length).toBeGreaterThan(0);
  });

  it("approved without a date: Tibio is forced and the form asks for the date", () => {
    const p = { ...BASE, paymentMethod: "financed" as const, creditStatus: "approved" as const };
    expect(temperatureIssues("warm", p).map((i) => i.field)).toEqual(["expectedPurchaseDate"]);
  });

  it("messages use the tenant's names for the levels", () => {
    const custom = { cold: { label: "Bajo" }, warm: { label: "Medio" }, hot: { label: "Alto" } };
    expect(temperatureIssues("hot", { ...WARM }, custom).map((i) => i.message)).toEqual([
      "Alto requiere enganche o apartado",
    ]);
  });
});

describe("creditRuleTemperatureReason() (QA round 6: no silent temperature change)", () => {
  const FINANCED = { ...WARM, paymentMethod: "financed" as const, financingCompanyId: "f1" };

  it("an approved credit lifting Frío to Tibio is recorded as automatic, with why", () => {
    expect(
      creditRuleTemperatureReason(
        { temperature: "cold", paymentMethod: "financed", creditStatus: "pending" },
        { ...FINANCED, creditStatus: "approved", temperature: "warm" },
      ),
    ).toBe(CREDIT_APPROVED_REASON);
  });

  it("losing the approval drops the level the data no longer supports, also automatic", () => {
    expect(
      creditRuleTemperatureReason(
        { temperature: "hot", paymentMethod: "financed", creditStatus: "approved" },
        { ...FINANCED, creditStatus: "rejected", hasDownPayment: true, temperature: "cold" },
      ),
    ).toBe(CREDIT_LOST_REASON);
  });

  it("the seller's own pick, or no change at all, is not automatic", () => {
    // Same temperature: nothing to explain.
    expect(
      creditRuleTemperatureReason(
        { temperature: "warm", paymentMethod: "financed", creditStatus: "approved" },
        { ...FINANCED, creditStatus: "approved", temperature: "warm" },
      ),
    ).toBeNull();
    // The seller raised it to Caliente after the enganche: their decision.
    expect(
      creditRuleTemperatureReason(
        { temperature: "warm", paymentMethod: "financed", creditStatus: "approved" },
        { ...FINANCED, creditStatus: "approved", hasDownPayment: true, temperature: "hot" },
      ),
    ).toBeNull();
    // Cash lead lowered by hand.
    expect(
      creditRuleTemperatureReason(
        { temperature: "warm", paymentMethod: "cash", creditStatus: null },
        { ...WARM, temperature: "cold" },
      ),
    ).toBeNull();
  });
});
