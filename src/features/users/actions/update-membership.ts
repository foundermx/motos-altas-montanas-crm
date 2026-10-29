"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { memberships } from "@/db/schema/memberships";
import { getBranchOrThrow } from "@/features/branches/queries/get-branches";
import { runAction } from "@/lib/actions/run-action";
import { diffChanges, recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";

import { countActiveAdmins, getMembershipOrThrow } from "../queries/get-membership-or-throw";
import { assertIdentityOwnedByTenant } from "../queries/identity-ownership";
import { updateMembershipSchema } from "../schemas/user-schema";
import {
  assertCanManageMembership,
  assertCanManageUsers,
  assertNotLastActiveAdmin,
  assertRoleAssignment,
} from "../services/membership-rules";

/**
 * Edits name (identity) + role/branch (membership). Rules (all server-side):
 *  - own membership: only the name can change (role/branch are locked);
 *  - branch managers: only sellers of their branch, and only the seller role;
 *  - branch is required for branch-scoped roles and normalized to null otherwise;
 *  - the last active admin can never be demoted.
 */
export async function updateMembership(input: unknown) {
  return runAction(
    {
      schema: updateMembershipSchema,
      permission: "users:view",
      handler: async ({ input, ctx }) => {
        assertCanManageUsers(ctx);
        const before = await getMembershipOrThrow(ctx, input.id);
        const isSelf = before.userId === ctx.userId;

        let next: { role: typeof before.role; branchId: string | null };
        if (isSelf) {
          const requestedBranch = input.branchId ?? null;
          if (
            input.role !== before.role ||
            (requestedBranch !== null && requestedBranch !== before.branchId)
          ) {
            throw AppError.businessRule("No puedes cambiar tu propio rol o sucursal");
          }
          next = { role: before.role, branchId: before.branchId };
        } else {
          assertCanManageMembership(ctx, before);
          next = assertRoleAssignment(ctx, input);
        }

        let nextBranchName: string | null = before.branchName;
        if (next.branchId !== before.branchId) {
          if (next.branchId) {
            const branch = await getBranchOrThrow(ctx, next.branchId);
            if (!branch.isActive) {
              throw AppError.validation("Sucursal inactiva", {
                branchId: ["La sucursal está inactiva"],
              });
            }
            nextBranchName = branch.name;
          } else {
            nextBranchName = null;
          }
        }

        if (next.role !== before.role) {
          assertNotLastActiveAdmin({
            current: { role: before.role, isActive: before.isActive },
            next: { role: next.role, isActive: before.isActive },
            activeAdminCount: await countActiveAdmins(ctx),
          });
        }

        const nameChanged = input.name !== before.name;
        if (nameChanged && !isSelf) await assertIdentityOwnedByTenant(ctx, before.userId);
        const roleChanged = next.role !== before.role;
        const branchChanged = next.branchId !== before.branchId;
        const whatsappPhone = input.whatsappPhone ?? null;
        const phoneChanged = whatsappPhone !== before.whatsappPhone;
        if (!nameChanged && !roleChanged && !branchChanged && !phoneChanged)
          return { id: before.id };

        await db.transaction(async (tx) => {
          if (nameChanged) {
            await tx.update(users).set({ name: input.name }).where(eq(users.id, before.userId));
          }
          if (roleChanged || branchChanged || phoneChanged) {
            await tx
              .update(memberships)
              .set({ role: next.role, branchId: next.branchId, whatsappPhone })
              .where(and(eq(memberships.id, before.id), eq(memberships.tenantId, ctx.tenantId)));
          }

          const base = {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            entityType: "user" as const,
            entityId: before.userId,
            entityLabel: input.name,
            branchId: next.branchId,
            metadata: { membershipId: before.id },
          };
          if (nameChanged || phoneChanged) {
            await recordActivity(tx, {
              ...base,
              action: "user.updated",
              changes: diffChanges(
                { name: before.name, whatsappPhone: before.whatsappPhone },
                { name: input.name, whatsappPhone },
                ["name", "whatsappPhone"],
              ),
            });
          }
          if (roleChanged) {
            await recordActivity(tx, {
              ...base,
              action: "user.role_changed",
              changes: { role: { from: before.role, to: next.role } },
            });
          }
          if (branchChanged) {
            await recordActivity(tx, {
              ...base,
              action: "user.branch_changed",
              changes: { branch: { from: before.branchName, to: nextBranchName } },
              metadata: {
                membershipId: before.id,
                fromBranchId: before.branchId,
                toBranchId: next.branchId,
              },
            });
          }
        });

        revalidatePath("/users");
        revalidatePath("/branches");
        return { id: before.id };
      },
    },
    input,
  );
}
