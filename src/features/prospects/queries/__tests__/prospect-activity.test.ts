import { QueryBuilder } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";

import { prospects } from "@/db/schema/prospects";

import { prospectLastActivityAt, prospectPastActivityAt } from "../prospect-activity";

vi.mock("server-only", () => ({}));

describe("prospectLastActivityAt", () => {
  it("correlates the follow-ups subquery when selected from `prospects` alone", () => {
    const { sql } = new QueryBuilder({ casing: "snake_case" })
      .select({ lastActivityAt: prospectLastActivityAt })
      .from(prospects)
      .toSQL();

    expect(sql).toContain(`"follow_ups"."prospect_id" = "prospects"."id"`);
    expect(sql).toContain(`"follow_ups"."tenant_id" = "prospects"."tenant_id"`);
  });

  it("the displayed activity never uses a scheduled date and is capped at now", () => {
    const { sql } = new QueryBuilder({ casing: "snake_case" })
      .select({ lastActivityAt: prospectPastActivityAt })
      .from(prospects)
      .toSQL();

    expect(sql).not.toContain("due_at");
    expect(sql).toMatch(/^select least\(now\(\), greatest\(/);
    expect(sql).toContain(`"follow_ups"."prospect_id" = "prospects"."id"`);
  });
});
