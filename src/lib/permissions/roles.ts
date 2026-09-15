import type { MembershipRole } from "@/db/schema/memberships";

export type Role = MembershipRole;

export const ROLES = [
  "admin",
  "general_manager",
  "branch_manager",
  "seller",
] as const satisfies readonly Role[];

/** Spanish labels shown in the UI. Internal role keys never change. */
export const ROLE_LABELS: Record<Role, string> = {
  admin: "Director / Admin",
  general_manager: "Gerente General",
  branch_manager: "Gerente de Sucursal",
  seller: "Vendedor",
};

/** Higher rank = broader authority. Used to prevent privilege escalation when managing users. */
export const ROLE_RANK: Record<Role, number> = {
  admin: 40,
  general_manager: 30,
  branch_manager: 20,
  seller: 10,
};

/** Roles whose visibility is limited to a single branch (membership.branchId is required). */
export function isBranchScopedRole(role: Role): boolean {
  return role === "branch_manager" || role === "seller";
}

/** Roles with tenant-wide read access. */
export function isTenantWideRole(role: Role): boolean {
  return role === "admin" || role === "general_manager";
}
