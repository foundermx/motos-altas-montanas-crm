import { describe, expect, it } from "vitest";

import {
  labelChangeIds,
  ACTION_GROUPS,
  ACTION_LABELS,
  ACTIVITY_ACTIONS,
  ACTIVITY_ENTITY_TYPES,
  actionEntityType,
  BRANCH_ENTITY_TYPES,
  describeActivity,
  ENTITY_TYPE_LABELS,
  entityHref,
  fieldLabel,
  formatChangeValue,
  summarizeChanges,
} from "./action-labels";

describe("filters for a branch manager", () => {
  it("offer no organization, branch, product or catalog actions (their log never has them)", () => {
    const offered = ACTION_GROUPS.filter((g) =>
      (BRANCH_ENTITY_TYPES as readonly string[]).includes(g.entityType),
    ).flatMap((g) => g.actions.map((a) => a.value));
    expect(offered).not.toContain("tenant.created");
    expect(offered).not.toContain("tenant.activity_purged");
    expect(offered.filter((a) => /^(branch|product|catalog|stage)\./.test(a))).toEqual([]);
    expect(offered).toEqual(
      expect.arrayContaining(["prospect.stage_changed", "interaction.deleted", "user.created"]),
    );
  });
});

describe("action labels", () => {
  it("every ActivityAction has a non-empty Spanish label", () => {
    for (const action of ACTIVITY_ACTIONS) {
      const label = ACTION_LABELS[action];
      expect(label, `missing label for ${action}`).toBeTypeOf("string");
      expect(label.trim().length, `empty label for ${action}`).toBeGreaterThan(0);
    }
    expect(Object.keys(ACTION_LABELS).sort()).toEqual([...ACTIVITY_ACTIONS].sort());
  });

  it("every entity type has a label", () => {
    for (const type of ACTIVITY_ENTITY_TYPES) {
      expect(ENTITY_TYPE_LABELS[type].trim().length).toBeGreaterThan(0);
    }
  });

  it("every action maps to a known entity type and appears in exactly one group", () => {
    for (const action of ACTIVITY_ACTIONS) {
      expect(actionEntityType(action), `no entity for ${action}`).not.toBeNull();
      const groups = ACTION_GROUPS.filter((g) => g.actions.some((a) => a.value === action));
      expect(groups, `${action} groups`).toHaveLength(1);
    }
    expect(actionEntityType("unknown.thing")).toBeNull();
  });
});

describe("describeActivity", () => {
  it("builds a summary with action, entity and up to 3 changes", () => {
    const d = describeActivity({
      action: "prospect.stage_changed",
      entityType: "prospect",
      entityLabel: "Ana López",
      changes: { stage: { from: "Nuevo", to: "Contactado" } },
    });
    expect(d.actionLabel).toBe("Cambió la etapa");
    expect(d.entityLabel).toBe("Prospecto");
    expect(d.summary).toBe("Cambió la etapa · Prospecto «Ana López» · Etapa: Nuevo → Contactado");
  });

  it("collapses extra changes into +N", () => {
    const d = describeActivity({
      action: "product.updated",
      entityType: "product",
      entityLabel: "Urbana 150",
      changes: {
        name: { from: "A", to: "B" },
        price: { from: 1, to: 2 },
        year: { from: 2024, to: 2025 },
        brand: { from: "X", to: "Y" },
      },
    });
    expect(d.summary).toContain("(+1)");
    expect(d.summary).not.toContain("Marca");
  });

  it("degrades gracefully for unknown actions/entities and missing label", () => {
    const d = describeActivity({ action: "widget.frobnicated", entityType: "widget" });
    expect(d.actionLabel).toBe("Widget frobnicated");
    expect(d.entityLabel).toBe("Widget");
    expect(d.summary).toBe("Widget frobnicated · Widget");
  });
});

describe("change formatting", () => {
  it("labels known fields and humanizes unknown ones", () => {
    expect(fieldLabel("assignedUserId")).toBe("Responsable");
    expect(fieldLabel("firstName")).toBe("Nombre");
    expect(fieldLabel("someOtherField")).toBe("Some other field");
  });

  it("formats primitive, null, boolean, date and object values safely", () => {
    expect(formatChangeValue(null)).toBe("—");
    expect(formatChangeValue("")).toBe("—");
    expect(formatChangeValue(true)).toBe("Sí");
    expect(formatChangeValue(false)).toBe("No");
    expect(formatChangeValue(32900)).toBe("32900");
    expect(formatChangeValue({ a: 1 })).toBe('{"a":1}');
    expect(formatChangeValue(["x", null])).toBe("x, —");
    expect(formatChangeValue("2026-01-05T10:30:00.000Z")).toMatch(/2026/);
  });

  it("summarizes changes in a stable order", () => {
    const rows = summarizeChanges({ price: { from: 1, to: 2 }, name: { from: "a", to: null } });
    expect(rows.map((r) => r.label)).toEqual(["Precio", "Nombre"]);
    expect(rows[1]?.to).toBe("—");
    expect(summarizeChanges(null)).toEqual([]);
  });

  it("links entities to their pages", () => {
    expect(entityHref("prospect", "abc")).toBe("/prospects/abc");
    expect(entityHref("user", "u1")).toBe("/users/u1");
    expect(entityHref("branch", "b1")).toBe("/branches");
    expect(entityHref("product", "p1")).toBe("/products");
    expect(entityHref("interaction", "i1")).toBeNull();
  });
});

describe("activity log in Spanish (QA 18)", () => {
  it("labels every audited field in Spanish", () => {
    const changes = {
      temperature: { from: "cold", to: "hot" },
      hasDownPayment: { from: false, to: true },
      title: { from: "a", to: "b" },
      whatsappPhone: { from: null, to: "2711234567" },
      status: { from: "pending", to: "cancelled" },
    };
    const out = summarizeChanges(changes);
    expect(out.map((c) => c.label)).toEqual([
      "Temperatura",
      "Enganche",
      "Título",
      "WhatsApp",
      "Estado",
    ]);
    expect(out[0]).toMatchObject({ from: "Frío", to: "Caliente" });
    expect(out[4]).toMatchObject({ from: "Pendiente", to: "Cancelado" });
    expect(summarizeChanges({ status: { from: "completed", to: "pending" } })[0]).toMatchObject({
      from: "Completado",
    });
  });

  it("shows names instead of ids", () => {
    const names = new Map([
      ["c1c1c1c1-0000-4000-8000-000000000001", "WhatsApp"],
      ["user-1", "Ana López"],
    ]);
    expect(
      labelChangeIds(
        {
          contactMethodId: { from: null, to: "c1c1c1c1-0000-4000-8000-000000000001" },
          assignedUserId: { from: "user-1", to: "user-unknown" },
          notes: { from: "user-1", to: "x" },
        },
        names,
      ),
    ).toEqual({
      contactMethodId: { from: null, to: "WhatsApp" },
      assignedUserId: { from: "Ana López", to: "user-unknown" },
      notes: { from: "user-1", to: "x" },
    });
  });
});
