import { addDays, subDays, subHours } from "date-fns";
import { eq } from "drizzle-orm";

import { db } from "@/db/client";
import { branches } from "@/db/schema/branches";
import { catalogItems, pipelineStages } from "@/db/schema/catalogs";
import { followUps } from "@/db/schema/follow-ups";
import { interactions } from "@/db/schema/interactions";
import { memberships, type MembershipRole } from "@/db/schema/memberships";
import { products } from "@/db/schema/products";
import { prospectProducts, prospects } from "@/db/schema/prospects";
import { tenants } from "@/db/schema/tenants";
import { provisionTenant } from "@/features/tenants/services/provision-tenant";
import { auth } from "@/lib/auth/auth";
import { recordActivity } from "@/lib/audit/record-activity";

import { assertNotProduction, createRng, pick } from "./guard";

/**
 * Development seed. Creates ONE demo tenant with branches, users for every role, catalogs,
 * products and fictitious prospects. Everything here is clearly fake — never real client data.
 */
async function main() {
  assertNotProduction("db:seed");

  const tenantName = process.env.SEED_TENANT_NAME ?? "Tenant Demo";
  const tenantSlug = process.env.SEED_TENANT_SLUG ?? "demo";
  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? "admin@demo.local").toLowerCase();
  const password = process.env.SEED_USERS_PASSWORD ?? "Password123!";
  const domain = adminEmail.split("@")[1] ?? "demo.local";
  const rng = createRng(7);

  const existing = await db.query.tenants.findFirst({ where: eq(tenants.slug, tenantSlug) });
  if (existing) {
    console.log(`Tenant "${tenantSlug}" already exists. Run \`pnpm db:reset\` first to reseed.`);
    return;
  }

  const tenant = await provisionTenant(db, { name: tenantName, slug: tenantSlug });
  console.log(`✓ tenant ${tenant.name} (${tenant.slug})`);

  const [centro, norte] = await db
    .insert(branches)
    .values([
      {
        tenantId: tenant.id,
        name: "Sucursal Centro",
        code: "CEN",
        city: "Ciudad Demo",
        phone: "555 000 0001",
      },
      {
        tenantId: tenant.id,
        name: "Sucursal Norte",
        code: "NOR",
        city: "Ciudad Demo",
        phone: "555 000 0002",
      },
    ])
    .returning();
  if (!centro || !norte) throw new Error("branches not created");
  console.log("✓ branches");

  type SeedUser = { name: string; email: string; role: MembershipRole; branchId: string | null };
  const seedUsers: SeedUser[] = [
    { name: "Ana Admin", email: adminEmail, role: "admin", branchId: null },
    {
      name: "Gabriel Gerente",
      email: `gerente@${domain}`,
      role: "general_manager",
      branchId: null,
    },
    {
      name: "Carla Centro",
      email: `gerente.centro@${domain}`,
      role: "branch_manager",
      branchId: centro.id,
    },
    {
      name: "Nora Norte",
      email: `gerente.norte@${domain}`,
      role: "branch_manager",
      branchId: norte.id,
    },
    { name: "Víctor Vendedor", email: `vendedor1@${domain}`, role: "seller", branchId: centro.id },
    { name: "Valeria Ventas", email: `vendedor2@${domain}`, role: "seller", branchId: centro.id },
    { name: "Nicolás Norte", email: `vendedor3@${domain}`, role: "seller", branchId: norte.id },
    { name: "Natalia Núñez", email: `vendedor4@${domain}`, role: "seller", branchId: norte.id },
  ];

  const userIds = new Map<string, string>();
  for (const u of seedUsers) {
    const res = await auth.api.signUpEmail({ body: { name: u.name, email: u.email, password } });
    userIds.set(u.email, res.user.id);
    await db.insert(memberships).values({
      tenantId: tenant.id,
      userId: res.user.id,
      role: u.role,
      branchId: u.branchId,
    });
    await recordActivity(db, {
      tenantId: tenant.id,
      actorUserId: null,
      action: "user.created",
      entityType: "user",
      entityId: res.user.id,
      entityLabel: u.name,
      branchId: u.branchId,
      metadata: { role: u.role, seed: true },
    });
  }
  console.log(`✓ ${seedUsers.length} users (password: ${password})`);

  const productRows = await db
    .insert(products)
    .values([
      {
        tenantId: tenant.id,
        name: "Urbana 150",
        brand: "Marca Demo",
        model: "U-150",
        year: 2025,
        price: "32900",
      },
      {
        tenantId: tenant.id,
        name: "Trabajo 125 Cargo",
        brand: "Marca Demo",
        model: "T-125",
        year: 2025,
        price: "28500",
      },
      {
        tenantId: tenant.id,
        name: "Deportiva 250",
        brand: "Marca Demo",
        model: "D-250",
        year: 2025,
        price: "64900",
      },
      {
        tenantId: tenant.id,
        name: "Doble Propósito 200",
        brand: "Marca Demo",
        model: "DP-200",
        year: 2024,
        price: "49900",
      },
      {
        tenantId: tenant.id,
        name: "Scooter 110",
        brand: "Marca Demo",
        model: "S-110",
        year: 2025,
        price: "24900",
      },
      {
        tenantId: tenant.id,
        name: "Touring 400",
        brand: "Marca Demo",
        model: "TR-400",
        year: 2024,
        price: "119900",
        isActive: false,
      },
    ])
    .returning();
  console.log(`✓ ${productRows.length} products`);

  const stages = await db.query.pipelineStages.findMany({
    where: eq(pipelineStages.tenantId, tenant.id),
  });
  const catalogs = await db.query.catalogItems.findMany({
    where: eq(catalogItems.tenantId, tenant.id),
  });
  const byType = (type: (typeof catalogs)[number]["type"]) =>
    catalogs.filter((c) => c.type === type);
  const contactMethods = byType("contact_method");
  const interactionTypes = byType("interaction_type");
  const outcomes = byType("interaction_outcome");
  const sources = byType("lead_source");

  const firstNames = [
    "Luis",
    "María",
    "José",
    "Fernanda",
    "Carlos",
    "Daniela",
    "Miguel",
    "Sofía",
    "Jorge",
    "Paola",
    "Andrés",
    "Lucía",
  ];
  const lastNames = [
    "García",
    "Hernández",
    "Martínez",
    "López",
    "González",
    "Pérez",
    "Rodríguez",
    "Sánchez",
    "Ramírez",
    "Torres",
  ];

  const sellersByBranch = new Map<string, string[]>();
  for (const u of seedUsers) {
    if (u.role === "seller" && u.branchId) {
      const list = sellersByBranch.get(u.branchId) ?? [];
      list.push(userIds.get(u.email)!);
      sellersByBranch.set(u.branchId, list);
    }
  }

  const now = new Date();
  let prospectCount = 0;
  for (const branch of [centro, norte]) {
    const sellers = sellersByBranch.get(branch.id) ?? [];
    for (let i = 0; i < 22; i++) {
      const createdAt = subHours(subDays(now, Math.floor(rng() * 60)), Math.floor(rng() * 12));
      const stage = pick(rng, stages);
      const assignedUserId = rng() < 0.9 ? pick(rng, sellers) : null;
      const converted = stage.category === "converted";
      const [p] = await db
        .insert(prospects)
        .values({
          tenantId: tenant.id,
          branchId: branch.id,
          assignedUserId,
          stageId: stage.id,
          firstName: pick(rng, firstNames),
          lastName: pick(rng, lastNames),
          phone: `55${String(Math.floor(rng() * 1e8)).padStart(8, "0")}`,
          email: rng() < 0.6 ? `prospecto${prospectCount + 1}@ejemplo.local` : null,
          contactMethodId: pick(rng, contactMethods).id,
          sourceId: pick(rng, sources).id,
          notes: rng() < 0.4 ? "Interesado en financiamiento." : null,
          createdAt,
          updatedAt: createdAt,
          stageChangedAt: addDays(createdAt, Math.floor(rng() * 5)),
          convertedAt: converted ? addDays(createdAt, 3 + Math.floor(rng() * 10)) : null,
          lastContactAt: rng() < 0.7 ? addDays(createdAt, Math.floor(rng() * 7)) : null,
        })
        .returning();
      if (!p) continue;
      prospectCount++;

      const primary = pick(
        rng,
        productRows.filter((x) => x.isActive),
      );
      await db
        .insert(prospectProducts)
        .values({ tenantId: tenant.id, prospectId: p.id, productId: primary.id, isPrimary: true });

      if (assignedUserId) {
        const nInteractions = Math.floor(rng() * 4);
        for (let k = 0; k < nInteractions; k++) {
          await db.insert(interactions).values({
            tenantId: tenant.id,
            prospectId: p.id,
            userId: assignedUserId,
            typeId: pick(rng, interactionTypes).id,
            outcomeId: pick(rng, outcomes).id,
            occurredAt: addDays(createdAt, k + 1),
            notes: rng() < 0.5 ? "Se envió información del modelo." : null,
          });
        }
        if (!converted && rng() < 0.6) {
          const due = addDays(now, Math.floor(rng() * 7) - 2);
          await db.insert(followUps).values({
            tenantId: tenant.id,
            prospectId: p.id,
            assignedUserId,
            createdByUserId: assignedUserId,
            title: pick(rng, [
              "Llamar para cotización",
              "Enviar promoción",
              "Confirmar visita",
              "Dar seguimiento a crédito",
            ]),
            typeId: pick(rng, interactionTypes).id,
            dueAt: due,
            status: due < subDays(now, 3) && rng() < 0.5 ? "completed" : "pending",
          });
        }
      }
    }
  }
  console.log(`✓ ${prospectCount} prospects with interactions and follow-ups`);
  console.log("\nSeed complete. Sign in with:");
  for (const u of seedUsers) console.log(`  ${u.role.padEnd(16)} ${u.email}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
