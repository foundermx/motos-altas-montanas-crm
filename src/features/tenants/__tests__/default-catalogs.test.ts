import { describe, expect, it } from "vitest";

import { OUTCOME_STAGE_CATEGORIES } from "@/features/prospects/services/stage-history-rules";

import { DEFAULT_CATALOG_ITEMS, DEFAULT_PIPELINE_STAGES } from "../services/default-catalogs";

describe("default interaction outcomes", () => {
  const mapped = DEFAULT_CATALOG_ITEMS.interaction_outcome
    .filter((o) => o.stageCategory)
    .map((o) => [o.label, o.stageCategory]);

  it("lead to a stage; No contestó and Incontactable to Nuevo (no contact)", () => {
    expect(mapped).toEqual([
      ["Contestó", "contacted"],
      ["No contestó", "new"],
      ["Interesado", "interested"],
      ["No interesado", "not_interested"],
      ["Cita agendada", "follow_up"],
      ["Incontactable", "new"],
    ]);
  });

  it("only to stages the interaction form can offer and every new tenant has", () => {
    for (const [, category] of mapped) {
      expect(OUTCOME_STAGE_CATEGORIES).toContain(category);
      expect(DEFAULT_PIPELINE_STAGES.some((s) => s.category === category)).toBe(true);
    }
  });
});
