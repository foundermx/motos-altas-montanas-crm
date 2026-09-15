import { AppError } from "@/lib/errors/app-error";

import { ROLE_PERMISSIONS, type Permission } from "./permissions";
import type { Role } from "./roles";

export type Actor = { role: Role };

/** Single source of truth for "can this role do X?". Never inline role checks elsewhere. */
export function can(actor: Actor, permission: Permission): boolean {
  return ROLE_PERMISSIONS[actor.role].includes(permission);
}

export function assertCan(actor: Actor, permission: Permission, message?: string): void {
  if (!can(actor, permission)) {
    throw AppError.forbidden(message);
  }
}
