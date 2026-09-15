import { eq } from "drizzle-orm";
import { parseArgs } from "node:util";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { memberships } from "@/db/schema/memberships";
import { tenants } from "@/db/schema/tenants";
import { tenantSlugSchema } from "@/features/tenants/schemas/tenant-schema";
import { provisionTenant } from "@/features/tenants/services/provision-tenant";
import { auth } from "@/lib/auth/auth";
import { recordActivity } from "@/lib/audit/record-activity";

/**
 * Provisions a real tenant with its first admin. Safe for production.
 *
 *   pnpm tenant:create --name "Empresa" --slug empresa --admin-email admin@empresa.com \
 *     --admin-name "Nombre" --password "S3cret!"
 *
 * If the admin email already exists as a user, only the membership is created.
 */
async function main() {
  const { values } = parseArgs({
    options: {
      name: { type: "string" },
      slug: { type: "string" },
      "admin-email": { type: "string" },
      "admin-name": { type: "string" },
      password: { type: "string" },
    },
  });

  const name = values.name?.trim();
  const slug = tenantSlugSchema.parse(values.slug ?? "");
  const adminEmail = values["admin-email"]?.trim().toLowerCase();
  const adminName = values["admin-name"]?.trim() ?? "Administrador";
  const password = values.password;

  if (!name || !adminEmail) throw new Error("--name and --admin-email are required");

  const existingTenant = await db.query.tenants.findFirst({ where: eq(tenants.slug, slug) });
  if (existingTenant) throw new Error(`Tenant slug "${slug}" already exists`);

  const tenant = await provisionTenant(db, { name, slug });

  let user = await db.query.users.findFirst({ where: eq(users.email, adminEmail) });
  if (!user) {
    if (!password || password.length < 8)
      throw new Error("--password (min 8 chars) is required for a new admin user");
    const res = await auth.api.signUpEmail({
      body: { name: adminName, email: adminEmail, password },
    });
    user = await db.query.users.findFirst({ where: eq(users.id, res.user.id) });
  }
  if (!user) throw new Error("Admin user could not be created");

  await db
    .insert(memberships)
    .values({ tenantId: tenant.id, userId: user.id, role: "admin", branchId: null });
  await recordActivity(db, {
    tenantId: tenant.id,
    actorUserId: null,
    action: "user.created",
    entityType: "user",
    entityId: user.id,
    entityLabel: user.name,
    metadata: { role: "admin", via: "tenant:create" },
  });

  console.log(`✓ Tenant "${tenant.name}" (${tenant.slug}) created with admin ${adminEmail}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
