import { describe, expect, it } from "vitest";

import type { PipelineStageCategory } from "@/db/schema/catalogs";

import {
  initialLastContactAt,
  advancesWithoutContact,
  backToNewNeedsReason,
  needsContact,
  outcomeStageOffer,
} from "../stage-history-rules";

const st = (id: string, category: PipelineStageCategory, sortOrder: number, isActive = true) => ({
  id,
  category,
  sortOrder,
  isActive,
});
const NEW = st("s-new", "new", 10);
const CONTACTED = st("s-contacted", "contacted", 20);
const INTERESTED = st("s-interested", "interested", 30);
const FOLLOW_UP = st("s-follow-up", "follow_up", 40);
const LOST = st("s-lost", "not_interested", 50);
const WON = st("s-won", "converted", 60);

describe("advancesWithoutContact()", () => {
  it("every stage but Nuevo and cancelling needs an interaction with contact", () => {
    for (const to of ["contacted", "interested", "follow_up", "converted"] as const) {
      expect(advancesWithoutContact(to, 0)).toBe(true);
      expect(advancesWithoutContact(to, 1)).toBe(false);
    }
  });

  it("whatever stage the lead comes from (not only Nuevo)", () => {
    // Same function for the detail select, "Mover a" and drag: the origin does not matter.
    expect(needsContact("interested")).toBe(true);
    expect(needsContact("follow_up")).toBe(true);
  });

  it("going back to Nuevo or cancelling never needs one", () => {
    expect(advancesWithoutContact("new", 0)).toBe(false);
    expect(advancesWithoutContact("not_interested", 0)).toBe(false);
  });
});

describe("backToNewNeedsReason()", () => {
  it("only when a contacted lead goes back to Nuevo", () => {
    expect(backToNewNeedsReason("interested", "new", true)).toBe(true);
    expect(backToNewNeedsReason("interested", "new", false)).toBe(false);
    expect(backToNewNeedsReason("new", "new", true)).toBe(false);
    expect(backToNewNeedsReason("interested", "contacted", true)).toBe(false);
  });
});

describe("outcomeStageOffer()", () => {
  it("offers the outcome's stage when it is further along the pipeline", () => {
    expect(outcomeStageOffer(NEW, INTERESTED)).toBe(INTERESTED);
    expect(outcomeStageOffer(CONTACTED, FOLLOW_UP)).toBe(FOLLOW_UP);
  });

  it("offers nothing when the lead is already there or further", () => {
    expect(outcomeStageOffer(INTERESTED, INTERESTED)).toBeNull();
    expect(outcomeStageOffer(FOLLOW_UP, INTERESTED)).toBeNull();
  });

  it("never reopens a closed lead nor jumps to a sale", () => {
    expect(outcomeStageOffer({ ...LOST, sortOrder: 5 }, INTERESTED)).toBeNull();
    expect(outcomeStageOffer({ ...WON, sortOrder: 5 }, INTERESTED)).toBeNull();
    expect(outcomeStageOffer(NEW, WON)).toBeNull();
  });

  it("'No interesado' offers the cancellation stage from any open stage", () => {
    expect(outcomeStageOffer(NEW, LOST)).toBe(LOST);
    expect(outcomeStageOffer({ ...FOLLOW_UP, sortOrder: 90 }, LOST)).toBe(LOST);
    expect(outcomeStageOffer(LOST, LOST)).toBeNull();
    expect(outcomeStageOffer(WON, LOST)).toBeNull();
  });

  it("an outcome leading to Nuevo (no contact) never moves the lead", () => {
    expect(outcomeStageOffer(NEW, NEW)).toBeNull();
    expect(outcomeStageOffer(CONTACTED, NEW)).toBeNull();
  });

  it("ignores an unmapped or inactive stage", () => {
    expect(outcomeStageOffer(NEW, null)).toBeNull();
    expect(outcomeStageOffer(NEW, { ...INTERESTED, isActive: false })).toBeNull();
  });
});

describe("initialLastContactAt()", () => {
  const now = new Date("2026-12-16T18:00:00.000Z");

  it("registering a lead past Nuevo means the contact happened right then", () => {
    for (const c of ["contacted", "interested", "follow_up", "converted"] as const) {
      expect(initialLastContactAt(c, now)).toBe(now);
    }
  });

  it("a lead registered in Nuevo has not been contacted yet", () => {
    expect(initialLastContactAt("new", now)).toBeNull();
  });
});
