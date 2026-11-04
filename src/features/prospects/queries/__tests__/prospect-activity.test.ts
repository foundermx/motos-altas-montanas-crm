import { QueryBuilder } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";

import { prospects } from "@/db/schema/prospects";

import { prospectLastActivityAt } from "../prospect-activity";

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
});
