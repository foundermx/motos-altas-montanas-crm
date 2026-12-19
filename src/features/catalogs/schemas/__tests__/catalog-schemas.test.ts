import { describe, expect, it } from "vitest";

import {
  createCatalogItemSchema,
  reorderCatalogItemsSchema,
  setCatalogItemActiveSchema,
} from "../catalog-item-schema";
import {
  createStageSchema,
  reorderStagesSchema,
  setDefaultStageSchema,
  stageFormSchema,
  updateStageSchema,
} from "../stage-schema";

const ID = "6f1c1d4e-2b3a-4c5d-8e9f-0a1b2c3d4e5f";

describe("stage schemas", () => {
  it("creates with defaults and trims", () => {
    expect(createStageSchema.parse({ name: " Nuevo ", category: "new" })).toEqual({
      name: "Nuevo",
      category: "new",
      isDefault: false,
    });
  });

  it("rejects invalid category and empty name", () => {
    expect(createStageSchema.safeParse({ name: "X", category: "won" }).success).toBe(false);
    expect(createStageSchema.safeParse({ name: "  ", category: "new" }).success).toBe(false);
  });

  it("update requires a uuid id", () => {
    expect(updateStageSchema.safeParse({ id: "1", name: "X", category: "new" }).success).toBe(
      false,
    );
    expect(updateStageSchema.safeParse({ id: ID, name: "X", category: "new" }).success).toBe(true);
  });

  it("reorder needs a non-empty uuid list; setDefault needs an id", () => {
    expect(reorderStagesSchema.safeParse({ ids: [] }).success).toBe(false);
    expect(reorderStagesSchema.safeParse({ ids: [ID, "nope"] }).success).toBe(false);
    expect(reorderStagesSchema.safeParse({ ids: [ID] }).success).toBe(true);
    expect(setDefaultStageSchema.safeParse({ id: ID }).success).toBe(true);
  });

  it("form schema accepts client values", () => {
    expect(
      stageFormSchema.safeParse({
        name: "Nuevo",
        category: "new",
        isDefault: true,
      }).success,
    ).toBe(true);
  });
});

describe("catalog item schemas", () => {
  it("requires a known type and a label", () => {
    expect(createCatalogItemSchema.parse({ type: "lead_source", label: " TikTok " })).toEqual({
      type: "lead_source",
      label: "TikTok",
    });
    expect(createCatalogItemSchema.safeParse({ type: "colors", label: "X" }).success).toBe(false);
    expect(createCatalogItemSchema.safeParse({ type: "lead_source", label: "" }).success).toBe(
      false,
    );
  });

  it("reorder and toggle carry the type", () => {
    expect(reorderCatalogItemsSchema.safeParse({ type: "contact_method", ids: [ID] }).success).toBe(
      true,
    );
    expect(reorderCatalogItemsSchema.safeParse({ ids: [ID] }).success).toBe(false);
    expect(
      setCatalogItemActiveSchema.safeParse({ type: "lead_source", id: ID, isActive: false })
        .success,
    ).toBe(true);
  });
});
