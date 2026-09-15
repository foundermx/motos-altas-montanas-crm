"use server";

import { AppError } from "@/lib/errors/app-error";
import { runAction } from "@/lib/actions/run-action";
import { writeActiveTenantCookie } from "@/lib/tenant/active-tenant-cookie";

import { switchTenantSchema } from "../schemas/tenant-schema";

/** Changes the active tenant. Only tenants where the user holds an active membership are allowed. */
export async function switchTenant(input: unknown) {
  return runAction(
    {
      schema: switchTenantSchema,
      handler: async ({ input, ctx }) => {
        const allowed = ctx.memberships.some((m) => m.tenantId === input.tenantId);
        if (!allowed) throw AppError.forbidden("No perteneces a esa organización");
        await writeActiveTenantCookie(input.tenantId);
        return { tenantId: input.tenantId };
      },
    },
    input,
  );
}
