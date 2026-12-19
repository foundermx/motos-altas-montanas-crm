import "server-only";

import { countOverdueByUser } from "@/features/follow-ups/queries/count-overdue-follow-ups";
import { getAssignableUsers } from "@/features/users/queries/get-assignable-users";
import { isTenantWideRole } from "@/lib/permissions/roles";
import { getDataScope } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";

/** Seller a lead can be given to, with the overdue follow-ups that block them (43). */
export type AssigneeOption = {
  id: string;
  name: string;
  branchId: string | null;
  tenantWide: boolean;
  overdue?: number;
};

export async function getAssigneeOptions(ctx: TenantContext): Promise<AssigneeOption[]> {
  const [users, overdue] = await Promise.all([
    getAssignableUsers(ctx, undefined, { sellersOnly: true }),
    // Whoever picks the seller sees who is blocked (43); sellers pick nobody.
    getDataScope(ctx).kind === "own"
      ? Promise.resolve(new Map<string, number>())
      : countOverdueByUser(ctx),
  ]);
  return users.map((u) => ({
    id: u.id,
    name: u.name,
    branchId: u.branchId,
    tenantWide: isTenantWideRole(u.role),
    overdue: overdue.get(u.id) ?? 0,
  }));
}
