import { and, eq, isNull, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

import { AppError } from "@/lib/errors/app-error";

import { isBranchScopedRole, type Role } from "./roles";

/**
 * The visibility scope of a member inside their tenant.
 *
 *  - tenant  → every record of the tenant (admin, general_manager)
 *  - branch  → records of one branch (branch_manager)
 *  - own     → records assigned to the user (seller)
 *
 * Filters only *narrow* this scope; they can never widen it.
 */
export type DataScope =
  | { kind: "tenant"; tenantId: string }
  | { kind: "branch"; tenantId: string; branchId: string }
  | { kind: "own"; tenantId: string; branchId: string | null; userId: string };

export type ScopeActor = { tenantId: string; userId: string; role: Role; branchId: string | null };

export function getDataScope(actor: ScopeActor): DataScope {
  switch (actor.role) {
    case "admin":
    case "general_manager":
      return { kind: "tenant", tenantId: actor.tenantId };
    case "branch_manager":
      if (!actor.branchId) {
        // Misconfigured membership: a branch manager without a branch sees nothing.
        throw AppError.forbidden("Tu usuario no tiene una sucursal asignada");
      }
      return { kind: "branch", tenantId: actor.tenantId, branchId: actor.branchId };
    case "seller":
      return {
        kind: "own",
        tenantId: actor.tenantId,
        branchId: actor.branchId,
        userId: actor.userId,
      };
  }
}

/** Columns a scoped table must expose to be filtered by `scopeCondition`. */
export type ScopedColumns = {
  tenantId: AnyPgColumn;
  branchId: AnyPgColumn;
  assignedUserId: AnyPgColumn;
  /** Optional soft-delete column; when provided, deleted rows are excluded. */
  deletedAt?: AnyPgColumn;
};

/**
 * Builds the WHERE fragment that restricts a query to what the actor may see.
 * Reused by prospects, pipeline, search, follow-ups, dashboard and metrics so the
 * authorization rule exists exactly once.
 */
export function scopeCondition(actor: ScopeActor, cols: ScopedColumns): SQL {
  const scope = getDataScope(actor);
  const parts: SQL[] = [eq(cols.tenantId, scope.tenantId)];
  if (cols.deletedAt) parts.push(isNull(cols.deletedAt));

  switch (scope.kind) {
    case "tenant":
      break;
    case "branch":
      parts.push(eq(cols.branchId, scope.branchId));
      break;
    case "own":
      parts.push(eq(cols.assignedUserId, scope.userId));
      break;
  }
  return and(...parts) ?? sql`true`;
}

/** Whether the actor may operate on a branch (for filters, creation, transfers). */
export function canAccessBranch(actor: ScopeActor, branchId: string): boolean {
  const scope = getDataScope(actor);
  if (scope.kind === "tenant") return true;
  return scope.branchId === branchId;
}

/**
 * Whether a member's reach includes `branchId`: tenant-wide roles always, branch-scoped roles only
 * their own. Takes any membership (not just the actor) and never throws, so jobs can loop over them.
 */
export function memberCoversBranch(
  member: { role: Role; branchId: string | null },
  branchId: string | null,
): boolean {
  if (!isBranchScopedRole(member.role)) return true;
  return member.branchId !== null && member.branchId === branchId;
}

/** Row-level check for a record that has branch + assignment (e.g. a loaded prospect). */
export function canAccessRecord(
  actor: ScopeActor,
  record: { tenantId: string; branchId: string; assignedUserId: string | null },
): boolean {
  if (record.tenantId !== actor.tenantId) return false;
  const scope = getDataScope(actor);
  switch (scope.kind) {
    case "tenant":
      return true;
    case "branch":
      return record.branchId === scope.branchId;
    case "own":
      return record.assignedUserId === scope.userId;
  }
}

export function assertCanAccessRecord(
  actor: ScopeActor,
  record: { tenantId: string; branchId: string; assignedUserId: string | null },
  entity = "Registro",
): void {
  // Out-of-scope rows are reported as NOT_FOUND to avoid leaking their existence.
  if (!canAccessRecord(actor, record)) throw AppError.notFound(entity);
}

/**
 * Narrows a requested branch filter to the actor's scope. Returns the effective branchId
 * (or null for "all branches I can see"). A request for a branch outside scope is ignored,
 * never honored.
 */
export function resolveBranchFilter(
  actor: ScopeActor,
  requested: string | null | undefined,
): string | null {
  const scope = getDataScope(actor);
  if (scope.kind === "tenant") return requested ?? null;
  return scope.branchId; // branch/own scopes are pinned to their branch (own may be null)
}

/** Whether a role must be pinned to a branch when creating a membership. */
export function requiresBranch(role: Role): boolean {
  return isBranchScopedRole(role);
}
