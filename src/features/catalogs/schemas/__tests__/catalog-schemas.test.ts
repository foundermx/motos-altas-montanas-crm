import { describe, expect, it } from "vitest";

import {
  catalogItemFormSchema,
  createCatalogItemSchema,
  optionalColorSchema,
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
    expect(createStageSchema.parse({ name: " Nuevo ", color: "#3b82f6", category: "new" })).toEqual(
      {
        name: "Nuevo",
        color: "#3b82f6",
        category: "new",
        isDefault: false,
      },
    );
  });

  it("rejects invalid color, category and empty name", () => {
    expect(createStageSchema.safeParse({ name: "X", color: "blue", category: "new" }).success).toBe(
      false,
    );
    expect(createStageSchema.safeParse({ name: "X", color: "#fff", category: "new" }).success).toBe(
      false,
    );
    expect(
      createStageSchema.safeParse({ name: "X", color: "#3b82f6", category: "won" }).success,
    ).toBe(false);
    expect(
      createStageSchema.safeParse({ name: "  ", color: "#3b82f6", category: "new" }).success,
    ).toBe(false);
  });

  it("update requires a uuid id", () => {
    expect(
      updateStageSchema.safeParse({ id: "1", name: "X", color: "#3b82f6", category: "new" })
        .success,
    ).toBe(false);
    expect(
      updateStageSchema.safeParse({ id: ID, name: "X", color: "#3b82f6", category: "new" }).success,
    ).toBe(true);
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
        color: "#3B82F6",
        category: "new",
        isDefault: true,
      }).success,
    ).toBe(true);
  });
});

describe("catalog item schemas", () => {
  it("normalizes optional color", () => {
    expect(optionalColorSchema.parse("")).toBeNull();
    expect(optionalColorSchema.parse(undefined)).toBeNull();
    expect(optionalColorSchema.parse(" #22c55e ")).toBe("#22c55e");
    expect(optionalColorSchema.safeParse("green").success).toBe(false);
  });

  it("requires a known type and a label", () => {
    expect(
      createCatalogItemSchema.parse({ type: "lead_source", label: " TikTok ", color: "" }),
    ).toEqual({
      type: "lead_source",
      label: "TikTok",
      color: null,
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

  it("form schema allows empty color but not garbage", () => {
    expect(catalogItemFormSchema.safeParse({ label: "X", color: "" }).success).toBe(true);
    expect(catalogItemFormSchema.safeParse({ label: "X", color: "#12" }).success).toBe(false);
  });
});
