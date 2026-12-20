import { describe, expect, it } from "vitest";

import {
  assignProspectsSchema,
  createProspectSchema,
  deleteProspectSchema,
  prospectFormSchema,
  prospectFormSchemaFor,
  transferProspectBranchSchema,
  updateProspectSchema,
} from "../prospect-schema";

const UUID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const UUID2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const UUID3 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

/** Minimum valid "Frío" prospect: name, phone, lead source and product. */
const BASE = {
  firstName: "Ana",
  phone: "55 1234 5678",
  email: "ana@example.com",
  sourceId: UUID,
  products: [{ productId: UUID2, quantity: 1 }],
};

function issuePaths(r: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) {
  return (r.error?.issues ?? []).map((i) => i.path.join("."));
}

describe("createProspectSchema — required fields", () => {
  it("names each missing field with the right gender", () => {
    const r = createProspectSchema.safeParse({
      ...BASE,
      sourceId: "",
      products: [{ productId: "", quantity: 1 }],
    });
    expect(r.error?.issues.map((i) => i.message)).toEqual([
      "Elige cómo llegó",
      "Moto de interés es requerida",
    ]);
  });

  it("accepts the minimum cold prospect and defaults temperature to cold", () => {
    const r = createProspectSchema.safeParse(BASE);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.temperature).toBe("cold");
      expect(r.data.email).toBe("ana@example.com");
      expect(r.data.hasDownPayment).toBe(false);
      expect(r.data.confirmDuplicateName).toBe(false);
    }
  });

  it("requires phone, lead source and the product of interest", () => {
    const r = createProspectSchema.safeParse({ firstName: "Ana" });
    expect(r.success).toBe(false);
    expect(issuePaths(r)).toEqual(expect.arrayContaining(["phone", "sourceId", "products"]));
  });

  it("email is optional for a cold lead but must be well formed", () => {
    const r = createProspectSchema.safeParse({ ...BASE, email: "" });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.email).toBeNull();
    expect(createProspectSchema.safeParse({ ...BASE, email: undefined }).success).toBe(true);
    expect(issuePaths(createProspectSchema.safeParse({ ...BASE, email: "nope" }))).toEqual([
      "email",
    ]);
  });

  it("warm and hot leads still require the email", () => {
    const r = createProspectSchema.safeParse({
      ...BASE,
      email: "",
      temperature: "warm",
      expectedPurchaseDate: "2099-01-10",
      paymentMethod: "cash",
      paymentInstrument: "cash",
    });
    expect(issuePaths(r)).toEqual(["email"]);
  });

  it("requires a full 10-digit phone", () => {
    expect(createProspectSchema.safeParse({ ...BASE, phone: "551234" }).success).toBe(false);
    expect(createProspectSchema.safeParse({ ...BASE, phone: "abc" }).success).toBe(false);
    expect(createProspectSchema.safeParse({ ...BASE, phone: "+52 (272) 123-4567" }).success).toBe(
      true,
    );
  });

  it("normalizes '' selects to null and lowercases email", () => {
    const r = createProspectSchema.safeParse({
      ...BASE,
      email: "ANA@Example.com",
      branchId: "",
      assignedUserId: "",
      stageId: "",
      contactMethodId: "",
      paymentMethod: "",
      creditStatus: "",
      expectedPurchaseDate: "",
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.email).toBe("ana@example.com");
      expect(r.data.branchId).toBeNull();
      expect(r.data.assignedUserId).toBeNull();
      expect(r.data.stageId).toBeNull();
      expect(r.data.contactMethodId).toBeNull();
      expect(r.data.paymentMethod).toBeNull();
      expect(r.data.creditStatus).toBeNull();
      expect(r.data.expectedPurchaseDate).toBeNull();
    }
  });

  it("rejects invalid ids", () => {
    expect(createProspectSchema.safeParse({ ...BASE, branchId: "x" }).success).toBe(false);
    expect(
      createProspectSchema.safeParse({ ...BASE, products: [{ productId: "nope", quantity: 1 }] })
        .success,
    ).toBe(false);
  });

  it("requires a first name", () => {
    expect(createProspectSchema.safeParse({ ...BASE, firstName: "  " }).success).toBe(false);
  });
});

describe("createProspectSchema — temperature rules", () => {
  const WARM = {
    ...BASE,
    temperature: "warm",
    email: "ana@example.com",
    expectedPurchaseDate: "2026-11-27",
    paymentMethod: "cash",
    paymentInstrument: "cash",
  };

  it("warm needs purchase date and payment method", () => {
    const r = createProspectSchema.safeParse({ ...BASE, temperature: "warm" });
    expect(r.success).toBe(false);
    expect(issuePaths(r)).toEqual(
      expect.arrayContaining(["expectedPurchaseDate", "paymentMethod"]),
    );
    expect(createProspectSchema.safeParse(WARM).success).toBe(true);
  });

  it("financed warm needs financing company and the credit approved (42)", () => {
    const r = createProspectSchema.safeParse({ ...WARM, paymentMethod: "financed" });
    expect(issuePaths(r)).toEqual(expect.arrayContaining(["financingCompanyId", "creditStatus"]));
    const financed = { ...WARM, paymentMethod: "financed", financingCompanyId: UUID3 };
    for (const creditStatus of ["pending", "rejected"]) {
      expect(issuePaths(createProspectSchema.safeParse({ ...financed, creditStatus }))).toEqual([
        "creditStatus",
      ]);
    }
    expect(createProspectSchema.safeParse({ ...financed, creditStatus: "approved" }).success).toBe(
      true,
    );
  });

  it("hot needs a down payment and, if financed, an approved credit", () => {
    expect(createProspectSchema.safeParse({ ...WARM, temperature: "hot" }).success).toBe(false);
    expect(
      createProspectSchema.safeParse({ ...WARM, temperature: "hot", hasDownPayment: true }).success,
    ).toBe(true);
    const financedHot = {
      ...WARM,
      temperature: "hot",
      paymentMethod: "financed",
      financingCompanyId: UUID3,
      creditStatus: "approved",
    };
    expect(createProspectSchema.safeParse(financedHot).success).toBe(false);
    expect(createProspectSchema.safeParse({ ...financedHot, hasDownPayment: true }).success).toBe(
      true,
    );
  });

  it("rejects an invalid purchase date", () => {
    expect(
      createProspectSchema.safeParse({ ...WARM, expectedPurchaseDate: "2026-13-40" }).success,
    ).toBe(false);
  });
});

describe("createProspectSchema — payment instrument and approved credit", () => {
  const FINANCED = {
    ...BASE,
    expectedPurchaseDate: "2026-11-27",
    paymentMethod: "financed",
    financingCompanyId: UUID3,
  };

  it("cash requires choosing card or cash; financed does not ask", () => {
    const r = createProspectSchema.safeParse({ ...BASE, paymentMethod: "cash" });
    expect(issuePaths(r)).toContain("paymentInstrument");
    expect(
      createProspectSchema.safeParse({ ...BASE, paymentMethod: "cash", paymentInstrument: "card" })
        .success,
    ).toBe(true);
    expect(createProspectSchema.safeParse({ ...FINANCED, creditStatus: "pending" }).success).toBe(
      true,
    );
  });

  it("an approved credit stores a Frío lead as Tibio; Tibio and Caliente stay", () => {
    const r = createProspectSchema.safeParse({
      ...FINANCED,
      creditStatus: "approved",
      temperature: "cold",
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.temperature).toBe("warm");
    const pending = createProspectSchema.safeParse({ ...FINANCED, creditStatus: "pending" });
    if (pending.success) expect(pending.data.temperature).toBe("cold");
  });

  it("the lifted Tibio level still needs the warm data", () => {
    const r = createProspectSchema.safeParse({
      ...BASE,
      paymentMethod: "financed",
      financingCompanyId: UUID3,
      creditStatus: "approved",
    });
    expect(issuePaths(r)).toContain("expectedPurchaseDate");
  });
});

describe("updateProspectSchema", () => {
  it("requires id and the same fields as create", () => {
    expect(updateProspectSchema.safeParse({ ...BASE, temperature: "cold" }).success).toBe(false);
    expect(updateProspectSchema.safeParse({ id: UUID, firstName: "Ana" }).success).toBe(false);
    expect(updateProspectSchema.safeParse({ ...BASE, id: UUID, temperature: "cold" }).success).toBe(
      true,
    );
  });

  it("never defaults the temperature to Frío when editing (QA round 6)", () => {
    const r = updateProspectSchema.safeParse({ ...BASE, id: UUID });
    expect(r.success).toBe(false);
    expect(r.error?.issues).toEqual([
      expect.objectContaining({ path: ["temperature"], message: "Temperatura es requerida" }),
    ]);
    // Editing another field keeps the temperature that was sent.
    const warm = updateProspectSchema.parse({
      ...BASE,
      id: UUID,
      firstName: "Ana María",
      temperature: "warm",
      expectedPurchaseDate: "2027-01-15",
      paymentMethod: "cash",
      paymentInstrument: "card",
    });
    expect(warm.temperature).toBe("warm");
  });
});

describe("assign / transfer / delete schemas", () => {
  it("assign requires a responsible (no null, no empty string)", () => {
    expect(assignProspectsSchema.safeParse({ ids: [UUID], assignedUserId: null }).success).toBe(
      false,
    );
    expect(assignProspectsSchema.safeParse({ ids: [UUID], assignedUserId: "u1" }).success).toBe(
      true,
    );
    expect(assignProspectsSchema.safeParse({ ids: [UUID], assignedUserId: "" }).success).toBe(
      false,
    );
  });
  it("transfer requires a branch and a responsible", () => {
    expect(transferProspectBranchSchema.safeParse({ id: UUID }).success).toBe(false);
    expect(
      transferProspectBranchSchema.safeParse({ id: UUID, branchId: UUID2, assignedUserId: "" })
        .success,
    ).toBe(false);
  });
  it("delete requires a uuid and a written reason", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    expect(deleteProspectSchema.safeParse({ id: "x", note: "Registro de prueba" }).success).toBe(
      false,
    );
    expect(deleteProspectSchema.safeParse({ id }).success).toBe(false);
    expect(deleteProspectSchema.safeParse({ id, note: "corto" }).success).toBe(false);
    expect(deleteProspectSchema.safeParse({ id, note: "Registro de prueba" }).success).toBe(true);
  });
});

describe("createProspectSchema — several motos", () => {
  const TWO = [
    { productId: UUID2, quantity: 1 },
    { productId: UUID3, quantity: 1 },
  ];
  it("allows several models or units only for cash", () => {
    expect(
      createProspectSchema.safeParse({
        ...BASE,
        products: TWO,
        paymentMethod: "cash",
        paymentInstrument: "card",
      }).success,
    ).toBe(true);
    expect(
      createProspectSchema.safeParse({
        ...BASE,
        products: [{ productId: UUID2, quantity: "4" }],
        paymentMethod: "cash",
        paymentInstrument: "cash",
      }).success,
    ).toBe(true);
    const financed = createProspectSchema.safeParse({
      ...BASE,
      products: TWO,
      paymentMethod: "financed",
    });
    expect(issuePaths(financed)).toContain("products");
    const undecided = createProspectSchema.safeParse({
      ...BASE,
      products: [{ productId: UUID2, quantity: 2 }],
    });
    expect(issuePaths(undecided)).toContain("products");
  });
  it("rejects zero or fractional quantities", () => {
    for (const quantity of [0, 1.5, -1]) {
      expect(
        createProspectSchema.safeParse({ ...BASE, products: [{ productId: UUID2, quantity }] })
          .success,
      ).toBe(false);
    }
  });
});

describe("prospectFormSchema (client)", () => {
  const FORM = { ...BASE, products: [{ productId: UUID2, quantity: "1" }], temperature: "cold" };
  it("mirrors the required fields", () => {
    const r = prospectFormSchema.safeParse({ firstName: "Ana", temperature: "cold" });
    expect(r.success).toBe(false);
    expect(issuePaths(r)).toEqual(expect.arrayContaining(["phone", "sourceId", "products"]));
  });
  it("accepts a cold lead without email but never a malformed one", () => {
    expect(prospectFormSchema.safeParse(FORM).success).toBe(true);
    expect(prospectFormSchema.safeParse({ ...FORM, email: "" }).success).toBe(true);
    expect(prospectFormSchema.safeParse({ ...FORM, email: "nope" }).success).toBe(false);
    expect(
      issuePaths(prospectFormSchema.safeParse({ ...FORM, email: "", temperature: "warm" })),
    ).toContain("email");
  });
  it("mirrors the temperature rules with string selects", () => {
    const r = prospectFormSchema.safeParse({ ...FORM, temperature: "warm", paymentMethod: "" });
    expect(issuePaths(r)).toEqual(
      expect.arrayContaining(["expectedPurchaseDate", "paymentMethod"]),
    );
  });
});

describe("every error in the first submit", () => {
  // Name missing (field rule) + Tibio without email (temperature) + financed with 2 units (motos).
  const BROKEN = {
    firstName: "",
    email: "",
    temperature: "warm",
    paymentMethod: "financed",
  };

  it("the form reports field and cross-field problems together", () => {
    const r = prospectFormSchema.safeParse({
      ...BASE,
      ...BROKEN,
      products: [{ productId: UUID2, quantity: "2" }],
    });
    expect(issuePaths(r)).toEqual(expect.arrayContaining(["firstName", "email", "products"]));
  });

  it("so does the server", () => {
    const r = createProspectSchema.safeParse({
      ...BASE,
      ...BROKEN,
      products: [{ productId: UUID2, quantity: 2 }],
    });
    expect(issuePaths(r)).toEqual(expect.arrayContaining(["firstName", "email", "products"]));
  });
});

describe("phone is stored as digits only", () => {
  it("keeps the 10-digit number however it was typed", () => {
    for (const typed of [
      "555-555-0104",
      "55 5555 0104",
      "(555) 555.0104",
      "+52 555 555 0104",
      "+52 1 555 555 0104",
    ]) {
      expect(createProspectSchema.parse({ ...BASE, phone: typed }).phone).toBe("5555550104");
    }
    expect(
      updateProspectSchema.parse({
        ...BASE,
        id: UUID3,
        phone: "555-555-0104",
        temperature: "cold",
      }).phone,
    ).toBe("5555550104");
  });
});

describe("prospectFormSchemaFor() — the server's create checks, in the first submit", () => {
  const WON = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const FORM = { ...BASE, products: [{ productId: UUID2, quantity: "1" }], temperature: "cold" };

  it("asks for the first interaction when the lead starts past Nuevo", () => {
    const NEW = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const CONTACTED = "ffffffff-ffff-4fff-8fff-ffffffffffff";
    const schema = prospectFormSchemaFor({
      convertedStageIds: [],
      newStageIds: [NEW],
      previousPurchaseDate: null,
    });
    const r = schema.safeParse({ ...FORM, stageId: CONTACTED });
    expect(r.error?.issues.map((i) => [i.path.join("."), i.message])).toEqual([
      ["firstInteractionTypeId", "Tipo de la primera interacción es requerido"],
      ["firstInteractionOutcomeId", "Resultado de la primera interacción es requerido"],
    ]);
    const done = { firstInteractionTypeId: UUID, firstInteractionOutcomeId: UUID3 };
    expect(schema.safeParse({ ...FORM, stageId: CONTACTED, ...done }).success).toBe(true);
    expect(schema.safeParse({ ...FORM, stageId: NEW }).success).toBe(true);
  });

  it("an empty create form shows every required error at once, Vendedor included", () => {
    const schema = prospectFormSchemaFor({
      convertedStageIds: [],
      previousPurchaseDate: null,
      requireAssignee: true,
    });
    const r = schema.safeParse({
      firstName: "",
      phone: "",
      sourceId: "",
      assignedUserId: "",
      products: [{ productId: "", quantity: "1" }],
      temperature: "cold",
    });
    expect(issuePaths(r)).toEqual(
      expect.arrayContaining([
        "firstName",
        "phone",
        "sourceId",
        "products.0.productId",
        "assignedUserId",
      ]),
    );
    expect(r.error?.issues.find((i) => i.path.join(".") === "assignedUserId")?.message).toBe(
      "Elige al vendedor responsable",
    );
  });

  it("a seller (pinned to themselves) or an edit never asks for it", () => {
    const schema = prospectFormSchemaFor({ convertedStageIds: [], previousPurchaseDate: null });
    expect(issuePaths(schema.safeParse({ ...FORM, assignedUserId: "" }))).not.toContain(
      "assignedUserId",
    );
  });

  it("adds a past purchase date and a sale without down payment to the field errors", () => {
    const schema = prospectFormSchemaFor({ convertedStageIds: [WON], previousPurchaseDate: null });
    const r = schema.safeParse({
      ...FORM,
      firstName: "",
      expectedPurchaseDate: "2020-01-01",
      stageId: WON,
      paymentMethod: "cash",
    });
    expect(issuePaths(r)).toEqual(
      expect.arrayContaining(["firstName", "expectedPurchaseDate", "stageId"]),
    );
  });

  it("leaves an unchanged past date alone (editing an old lead) and accepts a complete sale", () => {
    const schema = prospectFormSchemaFor({
      convertedStageIds: [WON],
      previousPurchaseDate: "2020-01-01",
    });
    const r = schema.safeParse({
      ...FORM,
      expectedPurchaseDate: "2020-01-01",
      stageId: WON,
      paymentMethod: "cash",
      paymentInstrument: "cash",
      hasDownPayment: true,
    });
    expect(r.success).toBe(true);
  });
});
