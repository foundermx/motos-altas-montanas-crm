import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  pgEnum,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { timestamps, tz } from "./_helpers";
import { users } from "./auth";
import { branches } from "./branches";
import { tenants } from "./tenants";

/**
 * Roles are a property of the user↔tenant relationship, never of the global user.
 * Labels (Director/Admin, Supervisor, Gerente de Sucursal, Vendedor) live in
 * `src/lib/permissions/roles.ts`.
 */
export const membershipRoleEnum = pgEnum("membership_role", [
  "admin",
  "general_manager",
  "branch_manager",
  "seller",
]);

/** One WhatsApp number per tenant; `handleActionError` shows its violation on the form field. */
export const WHATSAPP_PHONE_UNIQUE = "memberships_tenant_whatsapp_unique";

export const memberships = pgTable(
  "memberships",
  {
    id: uuid().primaryKey().defaultRandom(),
    tenantId: uuid()
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: membershipRoleEnum().notNull(),
    /** Required for branch-scoped roles (branch_manager, seller); optional for tenant-wide roles. */
    branchId: uuid(),
    isActive: boolean().notNull().default(true),
    /**
     * Member's WhatsApp number for the daily digest (per tenant: it is a work contact). Unique per
     * tenant by its last 10 digits, active membership or not (`WHATSAPP_PHONE_UNIQUE`).
     */
    whatsappPhone: varchar({ length: 30 }),
    /**
     * Last time this member used the CRM ("Último acceso"). Kept here because sessions are deleted on
     * sign-out and on inactivity. Written when the session is touched, not on every request.
     */
    lastSeenAt: tz(),
    /**
     * Dismissed ("Despedir"): gone from every list and never reactivated; only adding the same email
     * again brings them back. The row stays because leads, sales and the activity log point to it.
     */
    removedAt: tz(),
    ...timestamps,
  },
  (t) => [
    unique("memberships_tenant_id_user_id_unique").on(t.tenantId, t.userId),
    // Same digits as `normalizePhone`; `nullif` keeps digit-less values from colliding.
    uniqueIndex(WHATSAPP_PHONE_UNIQUE).on(
      t.tenantId,
      sql`nullif(right(regexp_replace(${t.whatsappPhone}, '\\D', '', 'g'), 10), '')`,
    ),
    foreignKey({
      columns: [t.tenantId, t.branchId],
      foreignColumns: [branches.tenantId, branches.id],
      name: "memberships_tenant_branch_fk",
    }).onDelete("restrict"),
    check("memberships_removed_is_inactive", sql`${t.removedAt} is null or ${t.isActive} = false`),
    index("memberships_user_id_idx").on(t.userId),
    index("memberships_tenant_id_branch_id_idx").on(t.tenantId, t.branchId),
    index("memberships_tenant_id_role_idx").on(t.tenantId, t.role),
  ],
);

export type Membership = typeof memberships.$inferSelect;
export type MembershipRole = (typeof membershipRoleEnum.enumValues)[number];
