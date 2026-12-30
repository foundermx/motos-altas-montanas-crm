import { AppError } from "@/lib/errors/app-error";
import { can } from "@/lib/permissions/can";
import {
  isBranchScopedRole,
  isTenantWideRole,
  ROLE_RANK,
  type Role,
} from "@/lib/permissions/roles";
import { requiresBranch } from "@/lib/permissions/scope";

/**
 * Pure authorization rules for user/membership management (M03). No I/O: every function
 * receives the actor, the target membership and any counts it needs, so the rules can be
 * unit-tested and reused by actions, queries and the page (to derive `canX` UI flags).
 *
 * Authority model:
 *  - `users:manage` (admin): any role, any branch of the tenant.
 *  - `users:manage_branch_sellers` (branch manager): only sellers of their own branch, and can
 *    only assign the seller role pinned to that branch.
 *  - Nobody edits their own role/branch, deactivates themselves, or removes the last active admin.
 */
export type MembershipActor = { userId: string; role: Role; branchId: string | null };
export type MembershipTarget = { userId: string; role: Role; branchId: string | null };
export type RoleAssignment = { role: Role; branchId: string | null };

/** Whether the actor may manage users at all (create button visibility + coarse server gate). */
export function canManageUsers(actor: { role: Role }): boolean {
  return can(actor, "users:manage") || can(actor, "users:manage_branch_sellers");
}

export function assertCanManageUsers(actor: { role: Role }): void {
  if (!canManageUsers(actor)) throw AppError.forbidden();
}

/**
 * Whether the actor may edit / deactivate / reset the password of a membership.
 * Self-management is excluded by default (own role, branch and status are off limits).
 */
export function canManageMembership(
  actor: MembershipActor,
  target: MembershipTarget,
  opts: { allowSelf?: boolean } = {},
): boolean {
  if (actor.userId === target.userId) {
    return Boolean(opts.allowSelf) && can(actor, "users:manage");
  }
  if (can(actor, "users:manage")) return true;
  if (can(actor, "users:manage_branch_sellers")) {
    return (
      target.role === "seller" && actor.branchId !== null && target.branchId === actor.branchId
    );
  }
  return false;
}

export function assertCanManageMembership(
  actor: MembershipActor,
  target: MembershipTarget,
  opts: { allowSelf?: boolean } = {},
): void {
  if (actor.userId === target.userId && !opts.allowSelf) {
    throw AppError.businessRule("No puedes modificar tu propia membresía");
  }
  if (!canManageMembership(actor, target, opts)) throw AppError.forbidden();
}

/**
 * Whether the actor may deactivate / reactivate a membership. Separate from editing on purpose:
 * branch managers can add sellers but never remove them (otherwise they could deactivate and
 * re-add a seller to clear restrictions). `users:set_active` without `users:manage` (supervisor)
 * only reaches members of a lower rank.
 */
export function canSetMembershipActive(actor: MembershipActor, target: MembershipTarget): boolean {
  if (actor.userId === target.userId) return false;
  if (!can(actor, "users:set_active")) return false;
  if (can(actor, "users:manage")) return true;
  return ROLE_RANK[target.role] < ROLE_RANK[actor.role];
}

export function assertCanSetMembershipActive(
  actor: MembershipActor,
  target: MembershipTarget,
): void {
  if (actor.userId === target.userId) {
    throw AppError.businessRule("No puedes desactivar tu propia membresía");
  }
  if (!canSetMembershipActive(actor, target)) throw AppError.forbidden();
}

/** Whether the actor may dismiss a member for good (`users:remove`, admin): never themselves. */
export function canRemoveMembership(actor: MembershipActor, target: MembershipTarget): boolean {
  return actor.userId !== target.userId && can(actor, "users:remove");
}

export function assertCanRemoveMembership(actor: MembershipActor, target: MembershipTarget): void {
  if (actor.userId === target.userId) throw AppError.businessRule("No puedes despedirte a ti");
  if (!canRemoveMembership(actor, target)) throw AppError.forbidden();
}

/**
 * Validates and normalizes the role/branch an actor wants to assign (create or update):
 *  - tenant-wide roles never carry a branch (normalized to null);
 *  - branch-scoped roles require a branch;
 *  - branch managers can only assign `seller` inside their own branch.
 * Errors are field-level so forms can show them inline.
 */
export function assertRoleAssignment(
  actor: MembershipActor,
  requested: { role: Role; branchId?: string | null | undefined },
): RoleAssignment {
  const branchId = requested.branchId ?? null;

  if (can(actor, "users:manage")) {
    if (requiresBranch(requested.role)) {
      if (!branchId) {
        throw AppError.validation("Selecciona una sucursal", {
          branchId: ["Este rol requiere una sucursal"],
        });
      }
      return { role: requested.role, branchId };
    }
    return { role: requested.role, branchId: null };
  }

  if (can(actor, "users:manage_branch_sellers")) {
    if (!actor.branchId) throw AppError.forbidden("Tu usuario no tiene una sucursal asignada");
    if (requested.role !== "seller") {
      throw AppError.forbidden("Solo puedes asignar el rol de vendedor");
    }
    if (branchId && branchId !== actor.branchId) {
      throw AppError.forbidden("Solo puedes gestionar usuarios de tu sucursal");
    }
    return { role: "seller", branchId: actor.branchId };
  }

  throw AppError.forbidden();
}

/** Roles the actor may assign (drives the role select). Empty when the actor cannot create. */
export function assignableRoles(actor: MembershipActor, all: readonly Role[]): Role[] {
  if (can(actor, "users:manage")) return [...all];
  if (can(actor, "users:manage_branch_sellers")) return ["seller"];
  return [];
}

/**
 * Roles the actor can ever see in the users list (drives the role filter). Branch-scoped
 * actors only see members of their branch, so tenant-wide roles never show up for them.
 */
export function visibleRoles(actor: { role: Role }, all: readonly Role[]): Role[] {
  if (isTenantWideRole(actor.role)) return [...all];
  return all.filter(isBranchScopedRole);
}

/**
 * Last-admin protection: true when applying `next` to `current` would leave the tenant with
 * no active admin. `activeAdminCount` is the number of active admin memberships *including*
 * the current one when it is an active admin.
 */
export function wouldRemoveLastActiveAdmin(args: {
  current: { role: Role; isActive: boolean };
  next: { role: Role; isActive: boolean };
  activeAdminCount: number;
}): boolean {
  const { current, next, activeAdminCount } = args;
  const isActiveAdmin = current.role === "admin" && current.isActive;
  if (!isActiveAdmin) return false;
  const staysActiveAdmin = next.role === "admin" && next.isActive;
  if (staysActiveAdmin) return false;
  return activeAdminCount <= 1;
}

export function assertNotLastActiveAdmin(args: {
  current: { role: Role; isActive: boolean };
  next: { role: Role; isActive: boolean };
  activeAdminCount: number;
}): void {
  if (wouldRemoveLastActiveAdmin(args)) {
    throw AppError.businessRule(
      "No puedes quitar al último administrador activo de la organización",
    );
  }
}
