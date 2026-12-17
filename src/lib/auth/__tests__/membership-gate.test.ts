import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** A deactivated member never gets a session: the gate runs before Better Auth stores one. */
const h = vi.hoisted(() => ({ where: null as unknown, rows: [] as unknown[] }));

vi.mock("server-only", () => ({}));
vi.mock("@/db/client", () => {
  const chain = {
    select: () => chain,
    from: () => chain,
    innerJoin: () => chain,
    where: (w: unknown) => {
      h.where = w;
      return chain;
    },
    limit: async () => h.rows,
  };
  return { db: chain };
});

import { INACTIVE_MEMBER_CODE, refuseInactiveMember } from "../membership-gate";

beforeEach(() => {
  h.rows = [];
});

describe("refuseInactiveMember()", () => {
  it("refuses a session to someone without an active membership", async () => {
    await expect(refuseInactiveMember({ userId: "u-baja" })).rejects.toMatchObject({
      status: "FORBIDDEN",
      body: { code: INACTIVE_MEMBER_CODE },
    });
    // Only active memberships of active tenants count.
    expect(new PgDialect().sqlToQuery(h.where as SQL).params).toEqual(["u-baja", true, true]);
  });

  it("lets an active member in", async () => {
    h.rows = [{ id: "m1" }];
    await expect(refuseInactiveMember({ userId: "u1" })).resolves.toBeUndefined();
  });
});
