import { describe, expect, it } from "vitest";

import {
  createInteractionSchema,
  interactionFormSchema,
  isNotFarFuture,
  MAX_FUTURE_MS,
} from "../schemas/interaction-schema";

const P = "11111111-1111-4111-8111-111111111111";
const T = "22222222-2222-4222-8222-222222222222";

describe("isNotFarFuture()", () => {
  const now = new Date(2026, 8, 16, 10, 0, 0);
  it("allows the past and up to 5 minutes of clock drift", () => {
    expect(isNotFarFuture(new Date(now.getTime() - 60_000), now)).toBe(true);
    expect(isNotFarFuture(now, now)).toBe(true);
    expect(isNotFarFuture(new Date(now.getTime() + MAX_FUTURE_MS), now)).toBe(true);
  });
  it("rejects anything further in the future", () => {
    expect(isNotFarFuture(new Date(now.getTime() + MAX_FUTURE_MS + 1), now)).toBe(false);
    expect(isNotFarFuture(new Date(now.getTime() + 60 * 60_000), now)).toBe(false);
  });
});

describe("createInteractionSchema", () => {
  it("rejects an occurredAt far in the future", () => {
    const future = new Date(Date.now() + 60 * 60_000).toISOString();
    const r = createInteractionSchema.safeParse({ prospectId: P, typeId: T, occurredAt: future });
    expect(r.success).toBe(false);
  });
  it("accepts a recent occurredAt and normalizes optional fields", () => {
    const r = createInteractionSchema.safeParse({
      prospectId: P,
      typeId: T,
      occurredAt: new Date(Date.now() - 5 * 60_000).toISOString(),
      outcomeId: "",
      notes: "  ",
    });
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.outcomeId).toBeNull();
    expect(r.data.notes).toBeNull();
    expect(r.data.occurredAt).toBeInstanceOf(Date);
  });
  it("requires a type and a valid date", () => {
    expect(
      createInteractionSchema.safeParse({ prospectId: P, occurredAt: new Date() }).success,
    ).toBe(false);
    expect(
      createInteractionSchema.safeParse({ prospectId: P, typeId: T, occurredAt: "x" }).success,
    ).toBe(false);
  });
});

describe("interactionFormSchema (client)", () => {
  it("rejects a datetime-local value in the far future", () => {
    const future = new Date(Date.now() + 2 * 60 * 60_000);
    const pad = (n: number) => String(n).padStart(2, "0");
    const local = `${future.getFullYear()}-${pad(future.getMonth() + 1)}-${pad(future.getDate())}T${pad(future.getHours())}:${pad(future.getMinutes())}`;
    expect(interactionFormSchema.safeParse({ typeId: T, occurredAt: local }).success).toBe(false);
    expect(interactionFormSchema.safeParse({ typeId: T, occurredAt: "" }).success).toBe(false);
    expect(
      interactionFormSchema.safeParse({ typeId: "", occurredAt: "2026-01-01T10:00" }).success,
    ).toBe(false);
  });
});
