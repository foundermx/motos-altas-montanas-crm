import { describe, expect, it } from "vitest";

import {
  agendaFiltersSchema,
  createFollowUpSchema,
  followUpFormSchema,
  updateFollowUpSchema,
} from "../schemas/follow-up-schema";

const P = "11111111-1111-4111-8111-111111111111";
const T = "22222222-2222-4222-8222-222222222222";

describe("createFollowUpSchema", () => {
  it("requires a valid dueAt", () => {
    const missing = createFollowUpSchema.safeParse({ prospectId: P, title: "Llamar" });
    expect(missing.success).toBe(false);
    const invalid = createFollowUpSchema.safeParse({ prospectId: P, title: "Llamar", dueAt: "x" });
    expect(invalid.success).toBe(false);
  });
  it("accepts an ISO dueAt and normalizes optional fields", () => {
    const r = createFollowUpSchema.safeParse({
      prospectId: P,
      title: "  Llamar  ",
      dueAt: "2026-09-20T15:00:00.000Z",
      typeId: "",
      assignedUserId: "",
      notes: "",
    });
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.title).toBe("Llamar");
    expect(r.data.dueAt).toBeInstanceOf(Date);
    expect(r.data.typeId).toBeNull();
    expect(r.data.assignedUserId).toBeNull();
    expect(r.data.notes).toBeNull();
  });
  it("rejects an empty title and a non-uuid type", () => {
    expect(
      createFollowUpSchema.safeParse({ prospectId: P, title: "", dueAt: new Date() }).success,
    ).toBe(false);
    expect(
      createFollowUpSchema.safeParse({
        prospectId: P,
        title: "x",
        dueAt: new Date(),
        typeId: "nope",
      }).success,
    ).toBe(false);
  });
});

describe("updateFollowUpSchema", () => {
  it("requires at least one change", () => {
    expect(updateFollowUpSchema.safeParse({ id: T }).success).toBe(false);
    expect(updateFollowUpSchema.safeParse({ id: T, dueAt: "2026-09-20T15:00:00Z" }).success).toBe(
      true,
    );
  });
});

describe("followUpFormSchema (client)", () => {
  it("flags a missing or invalid dueAt", () => {
    const base = { title: "Llamar", assignedUserId: "u1" };
    expect(followUpFormSchema.safeParse({ ...base, dueAt: "" }).success).toBe(false);
    expect(followUpFormSchema.safeParse({ ...base, dueAt: "not-a-date" }).success).toBe(false);
    expect(followUpFormSchema.safeParse({ ...base, dueAt: "2026-09-20T15:00" }).success).toBe(true);
  });
});

describe("agendaFiltersSchema", () => {
  it("falls back to safe defaults on garbage", () => {
    const r = agendaFiltersSchema.parse({ status: "bogus", view: "x", from: "nope" });
    expect(r.status).toBe("pending");
    expect(r.view).toBe("list");
    expect(r.from).toBeNull();
  });
  it("parses valid values", () => {
    const r = agendaFiltersSchema.parse({ status: "all", view: "week", date: "2026-09-16" });
    expect(r.status).toBe("all");
    expect(r.view).toBe("week");
    expect(r.date).toBeInstanceOf(Date);
  });
  it("accepts the overdue view the reminder links to", () => {
    expect(agendaFiltersSchema.parse({ status: "overdue" }).status).toBe("overdue");
  });
});
