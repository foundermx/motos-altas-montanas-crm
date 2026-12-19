import type { TenantContext } from "@/lib/tenant/types";

import type { UserRow } from "../components/member-actions";
import type { UserListItem } from "../queries/list-users";
import { canManageMembership, canSetMembershipActive } from "./membership-rules";

/** What the actor may do with a member, from the same pure rules the actions enforce. */
export function toUserRow(ctx: TenantContext, m: UserListItem): UserRow {
  const target = { userId: m.userId, role: m.role, branchId: m.branchId };
  const manageable = canManageMembership(ctx, target);
  return {
    ...m,
    isSelf: m.userId === ctx.userId,
    canEdit: manageable,
    canToggle: canSetMembershipActive(ctx, target),
    // An admin may reset their own password (allowSelf).
    canResetPassword: manageable || canManageMembership(ctx, target, { allowSelf: true }),
  };
}
