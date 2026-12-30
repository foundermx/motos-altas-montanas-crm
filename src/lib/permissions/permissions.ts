import type { Role } from "./roles";

/**
 * Coarse-grained permissions. Fine-grained scope (branch / assignment) is resolved by
 * `scope.ts`; a permission says *whether* a role can perform an action at all.
 */
export const PERMISSIONS = [
  "tenant:settings",
  "branches:view",
  "branches:create",
  "branches:update",
  "users:view",
  "users:manage",
  "users:manage_branch_sellers",
  /** Deactivate / reactivate members (branch managers can add sellers but never remove them). */
  "users:set_active",
  /** Dismiss a member for good (they leave every list) and re-add someone dismissed. Admin only. */
  "users:remove",
  "users:export",
  /** Approve / reject a member's request to change their WhatsApp number (branch managers: their branch). */
  "users:approve_phone_change",
  /** Change one's own WhatsApp number freely. Without it (sellers) it is captured once, then requested. */
  "profile:change_phone",
  "products:view",
  "products:manage",
  "products:export",
  "catalogs:manage",
  "prospects:view",
  "prospects:create",
  "prospects:update",
  "prospects:delete",
  "prospects:assign",
  "prospects:transfer_branch",
  "prospects:export",
  /** Move a converted lead (a closed sale) back to another stage. */
  "prospects:reopen_converted",
  /** Mark any lead in scope as not interested, with or without a seller (not only own leads). */
  "prospects:cancel_any",
  /** Register prospects even with overdue follow-ups (the block only targets sellers). */
  "prospects:bypass_overdue_block",
  /** Approve / reject a blocked seller's request to register one prospect. */
  "prospects:authorize_exception",
  "interactions:create",
  /** Soft-delete an interaction (marked with who and when). Sellers never delete history. */
  "interactions:delete",
  "follow_ups:manage",
  "follow_ups:export",
  "dashboard:view",
  "dashboard:compare_branches",
  "activity_log:view",
  "activity_log:export",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ALL: readonly Permission[] = PERMISSIONS;

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  admin: ALL,
  general_manager: [
    "branches:view",
    "branches:update",
    "users:view",
    "users:set_active",
    "products:view",
    "products:manage",
    "prospects:view",
    "prospects:create",
    "prospects:update",
    "prospects:delete",
    "prospects:assign",
    "prospects:transfer_branch",
    "prospects:export",
    "prospects:reopen_converted",
    "prospects:cancel_any",
    "prospects:bypass_overdue_block",
    "prospects:authorize_exception",
    "interactions:create",
    "interactions:delete",
    "follow_ups:manage",
    "follow_ups:export",
    "dashboard:view",
    "dashboard:compare_branches",
    "activity_log:view",
    "activity_log:export",
    "users:export",
    "products:export",
    "users:approve_phone_change",
    "profile:change_phone",
  ],
  branch_manager: [
    "branches:view",
    "users:view",
    "users:manage_branch_sellers",
    "products:view",
    "products:manage",
    "prospects:view",
    "prospects:create",
    "prospects:update",
    "prospects:delete",
    "prospects:assign",
    "prospects:reopen_converted",
    "prospects:cancel_any",
    "prospects:bypass_overdue_block",
    "prospects:authorize_exception",
    "interactions:create",
    "interactions:delete",
    "follow_ups:manage",
    "dashboard:view",
    "activity_log:view",
    "users:approve_phone_change",
    "profile:change_phone",
  ],
  seller: [
    "products:view",
    "prospects:view",
    "prospects:create",
    "prospects:update",
    "interactions:create",
    "follow_ups:manage",
    "dashboard:view",
  ],
};
