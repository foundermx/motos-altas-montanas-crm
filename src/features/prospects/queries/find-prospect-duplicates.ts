import "server-only";

import { and, eq, isNull, ne, sql, type SQL } from "drizzle-orm";

import { db, type DbExecutor } from "@/db/client";
import { users } from "@/db/schema/auth";
import { branches } from "@/db/schema/branches";
import { prospects } from "@/db/schema/prospects";
import type { TenantContext } from "@/lib/tenant/types";
import { normalizePhone } from "@/lib/utils/phone";

import {
  normalizePersonName,
  PERSON_NAME_SQL_FROM,
  PERSON_NAME_SQL_TO,
} from "../services/normalize-name";

export type DuplicateMatch = {
  id: string;
  folio: number;
  fullName: string;
  branchId: string;
  branchName: string;
  assignedUserId: string | null;
  assignedUserName: string | null;
};

/** `phone` is the oldest lead with that phone (the original); `phones` all of them. */
export type ProspectDuplicates = {
  phone: DuplicateMatch | null;
  phones: DuplicateMatch[];
  name: DuplicateMatch[];
};

const normalizedNameSql = sql<string>`trim(regexp_replace(lower(translate(concat_ws(' ', ${prospects.firstName}, ${prospects.lastName}), ${PERSON_NAME_SQL_FROM}, ${PERSON_NAME_SQL_TO})), '\\s+', ' ', 'g'))`;

/**
 * Live prospects of the WHOLE tenant that share the phone or the full name.
 *
 * Deliberately NOT narrowed by `scopeCondition`: duplicates must be detected across every
 * branch and seller (a seller of another branch cannot register the same person). Only the
 * minimum to explain the block is returned (folio, branch, seller) — never contact data — and
 * `describeMatch` hides even that from whoever cannot see the other branch.
 * Soft-deleted prospects are free to be registered again.
 */
export async function findProspectDuplicates(
  ctx: Pick<TenantContext, "tenantId">,
  input: { phone?: string | null; firstName?: string | null; lastName?: string | null },
  opts: { excludeId?: string; executor?: DbExecutor } = {},
): Promise<ProspectDuplicates> {
  const executor = opts.executor ?? db;
  const phone = normalizePhone(input.phone);
  const name = input.firstName ? normalizePersonName(input.firstName, input.lastName) : "";
  // Same person captured the other way around ("Núñez" + "María" vs "María" + "Núñez").
  const reversedName =
    input.firstName && input.lastName ? normalizePersonName(input.lastName, input.firstName) : name;

  const base: (SQL | undefined)[] = [
    eq(prospects.tenantId, ctx.tenantId),
    isNull(prospects.deletedAt),
    opts.excludeId ? ne(prospects.id, opts.excludeId) : undefined,
  ];

  const select = () =>
    executor
      .select({
        id: prospects.id,
        folio: prospects.folio,
        fullName: sql<string>`concat_ws(' ', ${prospects.firstName}, ${prospects.lastName})`,
        branchId: prospects.branchId,
        branchName: branches.name,
        assignedUserId: prospects.assignedUserId,
        assignedUserName: users.name,
      })
      .from(prospects)
      .innerJoin(branches, eq(branches.id, prospects.branchId))
      .leftJoin(users, eq(users.id, prospects.assignedUserId));

  const [phoneRows, nameRows] = await Promise.all([
    phone
      ? select()
          .where(and(...base, eq(prospects.phoneNormalized, phone)))
          .orderBy(prospects.folio)
          // ponytail: after agreements a phone lives in a few leads; 20 is far more than real.
          .limit(20)
      : Promise.resolve([]),
    name
      ? select()
          .where(and(...base, sql`${normalizedNameSql} in (${name}, ${reversedName})`))
          .orderBy(prospects.folio)
          .limit(3)
      : Promise.resolve([]),
  ]);

  return { phone: phoneRows[0] ?? null, phones: phoneRows, name: nameRows };
}

/**
 * Serializes concurrent registrations of the same phone inside a tenant (transaction-scoped
 * advisory lock) so two sellers saving at the same instant cannot both pass the check.
 */
export async function lockProspectPhone(
  tx: DbExecutor,
  tenantId: string,
  phoneNormalized: string,
): Promise<void> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`prospect-phone:${tenantId}:${phoneNormalized}`}, 0))`,
  );
}
