import type { TenantSettings } from "@/db/schema/tenants";
import type { Role } from "@/lib/permissions/roles";

export type TenantMembershipSummary = {
  membershipId: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  role: Role;
};

/**
 * Trusted, server-derived context for the current request:
 * session → user → active membership → tenant + role + branch.
 * This is the ONLY source of tenantId used for authorization and data access.
 */
export type TenantContext = {
  userId: string;
  user: {
    id: string;
    name: string;
    email: string;
    image: string | null;
    /** Admin-chosen password still in use: the app shell forces a change before continuing. */
    mustChangePassword: boolean;
  };
  tenantId: string;
  tenant: { id: string; name: string; slug: string; settings: TenantSettings };
  membershipId: string;
  role: Role;
  branchId: string | null;
  branchName: string | null;
  /** All active memberships (for the tenant switcher). */
  memberships: TenantMembershipSummary[];
};
