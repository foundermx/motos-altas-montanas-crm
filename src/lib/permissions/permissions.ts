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
  "users:export",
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
  "interactions:create",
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
    "products:view",
    "prospects:view",
    "prospects:create",
    "prospects:update",
    "prospects:delete",
    "prospects:assign",
    "prospects:transfer_branch",
    "prospects:export",
    "interactions:create",
    "follow_ups:manage",
    "follow_ups:export",
    "dashboard:view",
    "dashboard:compare_branches",
    "activity_log:view",
    "activity_log:export",
    "users:export",
    "products:export",
  ],
  branch_manager: [
    "branches:view",
    "users:view",
    "users:manage_branch_sellers",
    "products:view",
    "prospects:view",
    "prospects:create",
    "prospects:update",
    "prospects:delete",
    "prospects:assign",
    "interactions:create",
    "follow_ups:manage",
    "dashboard:view",
    "activity_log:view",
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
