import { describe, expect, it } from "vitest";

import { ACTIVITY_ACTIONS } from "@/features/audit-log/action-labels";

import {
  ACTION_RETENTION,
  ACTIVITY_RETENTION_MONTHS_OPTIONS,
  DEFAULT_ACTIVITY_RETENTION_MONTHS,
  isActivityRetentionMonths,
  OPERATIONAL_ACTIONS,
  retentionCutoff,
  tenantActivityRetentionMonths,
} from "../retention";

describe("ACTION_RETENTION", () => {
  it("classifies every known action", () => {
    expect(Object.keys(ACTION_RETENTION).sort()).toEqual([...ACTIVITY_ACTIONS].sort());
  });

  it("only the high-volume echo of interactions and follow-ups is operational", () => {
    for (const action of ACTIVITY_ACTIONS) {
      const expected =
        action.startsWith("interaction.") || action.startsWith("follow_up.")
          ? "operational"
          : "permanent";
      expect(ACTION_RETENTION[action], action).toBe(expected);
    }
    expect(OPERATIONAL_ACTIONS).toEqual(
      ACTIVITY_ACTIONS.filter((a) => ACTION_RETENTION[a] === "operational"),
    );
  });

  it("never lets the purge touch the prospect change history or the purge record itself", () => {
    for (const action of ACTIVITY_ACTIONS.filter((a) => a.startsWith("prospect."))) {
      expect(OPERATIONAL_ACTIONS).not.toContain(action);
    }
    expect(OPERATIONAL_ACTIONS).not.toContain("tenant.activity_purged");
  });
});

describe("tenantActivityRetentionMonths()", () => {
  it("defaults to 12 months when the setting is missing or invalid", () => {
    expect(DEFAULT_ACTIVITY_RETENTION_MONTHS).toBe(12);
    expect(tenantActivityRetentionMonths({})).toBe(12);
    expect(tenantActivityRetentionMonths({ activityRetentionMonths: 7 })).toBe(12);
    expect(tenantActivityRetentionMonths({ activityRetentionMonths: 0 })).toBe(12);
  });

  it("honours every offered option", () => {
    for (const months of ACTIVITY_RETENTION_MONTHS_OPTIONS) {
      expect(isActivityRetentionMonths(months)).toBe(true);
      expect(tenantActivityRetentionMonths({ activityRetentionMonths: months })).toBe(months);
    }
    expect(isActivityRetentionMonths("12")).toBe(false);
  });
});

describe("retentionCutoff()", () => {
  it("subtracts whole calendar months", () => {
    const now = new Date(2026, 8, 21, 9, 0, 0);
    expect(retentionCutoff(now, 12)).toEqual(new Date(2025, 8, 21, 9, 0, 0));
    expect(retentionCutoff(now, 3)).toEqual(new Date(2026, 5, 21, 9, 0, 0));
  });
  it("clamps to the last day of shorter months", () => {
    expect(retentionCutoff(new Date(2026, 4, 31), 3)).toEqual(new Date(2026, 1, 28));
  });
});
