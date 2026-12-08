import { describe, expect, it } from "vitest";

import { buildDailyDigest, hasDigestContent } from "../whatsapp-digest";

const base = {
  name: "Luis López",
  dueToday: 2,
  overdue: 1,
  todayNames: ["Margarita"],
  teamLate: [],
};

describe("daily WhatsApp digest", () => {
  it("builds the template params in order with the agenda link", () => {
    const m = buildDailyDigest(base, "2721234567", "pendientes_diarios");
    expect(m.templateId).toBe("pendientes_diarios");
    expect(m.bodyParams).toEqual(["Luis", "2", "1", "Margarita"]);
    expect(m.buttonUrlSuffix).toBe("follow-ups");
    expect(m.text).toContain("Hola Luis");
  });

  it("includes the team line for managers and skips empty digests", () => {
    const m = buildDailyDigest(
      { ...base, dueToday: 0, overdue: 0, todayNames: [], teamLate: ["Ana (3)"] },
      "x",
      "t",
    );
    expect(m.bodyParams?.[3]).toBe("Equipo con vencidos: Ana (3)");
    const both = buildDailyDigest({ ...base, teamLate: ["Ana (3)"] }, "x", "t");
    expect(both.bodyParams?.[3]).toBe("Margarita · Equipo con vencidos: Ana (3)");
    const onlyLate = buildDailyDigest({ ...base, dueToday: 0, todayNames: [] }, "x", "t");
    expect(onlyLate.bodyParams?.[3]).toBe("Sin clientes para hoy");
    expect(hasDigestContent({ ...base, dueToday: 0, overdue: 0, teamLate: [] })).toBe(false);
  });
});
