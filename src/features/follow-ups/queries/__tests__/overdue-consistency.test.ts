import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * "Vencidos" means the same in the counter, the list, its label and the seller block: pending and
 * due before now. The zone of the computer running the code must never change the answer.
 */
const h = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], wheres: [] as unknown[] }));

vi.mock("server-only", () => ({}));
vi.mock("@/features/users/queries/get-assignable-users", () => ({
  getUserOptions: async () => [],
}));
vi.mock("@/db/client", () => {
  const chain = {
    select: () => chain,
    from: () => chain,
    innerJoin: () => chain,
    leftJoin: () => chain,
    where: (w: unknown) => {
      h.wheres.push(w);
      return Object.assign(Promise.resolve(h.rows), chain);
    },
    orderBy: () => chain,
    limit: async () => h.rows,
  };
  return { db: chain };
});

import type { TenantContext } from "@/lib/tenant/types";

import { agendaFiltersSchema } from "../../schemas/follow-up-schema";
import { bucketFollowUps, isOverdue } from "../../services/bucket-follow-ups";
import { blockingFollowUps } from "../count-overdue-follow-ups";
import { listAgenda } from "../list-agenda";

const TZ = "America/Mexico_City";
const ctx = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  userId: "u-director",
  role: "admin",
  branchId: null,
  tenant: { settings: { timezone: TZ } },
} as unknown as TenantContext;

const params = (where: unknown) => new PgDialect().sqlToQuery(where as SQL).params;

/** Mexico City is UTC-6: midnight of December 17 is 06:00Z. */
const MIDNIGHT = new Date("2026-12-17T06:00:00.000Z");
const DUE = [
  "2026-12-16T18:00:00.000Z", // Dec 16, 12:00
  "2026-12-17T05:59:59.999Z", // Dec 16, 23:59:59.999
  "2026-12-17T06:00:00.000Z", // Dec 17, 00:00 sharp
  "2026-12-17T06:00:00.001Z",
  "2026-12-17T18:00:00.000Z", // Dec 17, 12:00
  "2026-12-18T05:59:59.999Z", // Dec 17, 23:59:59.999
  "2026-12-18T06:00:00.000Z", // Dec 18, 00:00
];

const CASES = [
  { name: "one ms before midnight", now: new Date(MIDNIGHT.getTime() - 1), overdue: 1, today: 1 },
  { name: "midnight sharp", now: MIDNIGHT, overdue: 2, today: 4 },
  { name: "one ms after midnight", now: new Date(MIDNIGHT.getTime() + 1), overdue: 3, today: 3 },
  // The reported bug: due today 12:00, seen at 12:01, with the counter at 0.
  { name: "today 12:00 at 12:01", now: new Date("2026-12-17T18:01:00Z"), overdue: 5, today: 1 },
];
/** The computer's zone: behind and ahead of Mexico City, where "today" is another date. */
const COMPUTER_ZONES = [TZ, "UTC", "Asia/Tokyo", "Pacific/Kiritimati", "Pacific/Pago_Pago"];

afterEach(() => {
  vi.unstubAllEnvs();
  h.rows = [];
  h.wheres = [];
});

describe.each(COMPUTER_ZONES)("overdue with the computer in %s", (zone) => {
  it.each(CASES)("$name: counter = list = label", async ({ now, overdue, today }) => {
    vi.stubEnv("TZ", zone);
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);
    h.rows = DUE.map((iso) => ({ id: iso, status: "pending", dueAt: new Date(iso) }));

    const { items, summary } = await listAgenda(ctx, agendaFiltersSchema.parse({}), now);

    expect(summary).toMatchObject({ overdue, today });
    expect(bucketFollowUps(items, now, TZ).overdue).toHaveLength(summary.overdue);
    expect(items.filter((i) => isOverdue(i.dueAt, now))).toHaveLength(summary.overdue);
  });
});

describe("overdue in SQL", () => {
  it("the 'Vencidos' filter and the seller block cut at the same instant as the counter", async () => {
    await listAgenda(ctx, agendaFiltersSchema.parse({ status: "overdue" }), MIDNIGHT);
    for (const where of [h.wheres[0], blockingFollowUps(ctx, MIDNIGHT)]) {
      expect(params(where)).toEqual(expect.arrayContaining(["pending", MIDNIGHT.toISOString()]));
    }
  });
});
