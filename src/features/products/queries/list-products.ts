import "server-only";

import { and, asc, count, desc, eq, ilike, isNotNull, or, sql, type SQL } from "drizzle-orm";

import { db } from "@/db/client";
import { products, type ProductType } from "@/db/schema/products";
import { prospectProducts, prospects } from "@/db/schema/prospects";
import { assertCan } from "@/lib/permissions/can";
import { scopeCondition } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";

import type { ProductFilters } from "../schemas/product-schema";

export type ProductListItem = {
  id: string;
  name: string;
  brand: string | null;
  model: string | null;
  year: number | null;
  /** Numeric string from the DB ("45000.00"); format with `formatCurrency`. */
  price: string | null;
  description: string | null;
  type: ProductType | null;
  /** Set while it has a photo (`productPhotoUrl`). */
  photoUpdatedAt: Date | null;
  isActive: boolean;
  /** Non-deleted prospects (within the actor's scope) interested in this product. */
  interestedCount: number;
};

export type ProductListResult = {
  items: ProductListItem[];
  total: number;
  page: number;
  pageSize: number;
};

/**
 * Paginated product list of the tenant. Products are tenant-wide (no branch scope); the
 * "interested prospects" count only includes prospects the actor is allowed to see.
 */
export async function listProducts(
  ctx: TenantContext,
  filters: ProductFilters,
  /** Only this product (its detail page). */
  id?: string,
): Promise<ProductListResult> {
  assertCan(ctx, "products:view");

  const conditions: (SQL | undefined)[] = [eq(products.tenantId, ctx.tenantId)];
  if (id) conditions.push(eq(products.id, id));
  if (!filters.includeInactive) conditions.push(eq(products.isActive, true));
  if (filters.q) {
    const term = `%${filters.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    conditions.push(
      or(ilike(products.name, term), ilike(products.brand, term), ilike(products.model, term)),
    );
  }
  const where = and(...conditions);

  // A lead counts once for every moto it carries (cash leads may carry several).
  const interested = db
    .select({
      productId: prospectProducts.productId,
      count: sql<number>`count(distinct ${prospects.id})::int`.as("interested_count"),
    })
    .from(prospectProducts)
    .innerJoin(
      prospects,
      and(
        eq(prospects.id, prospectProducts.prospectId),
        eq(prospects.tenantId, prospectProducts.tenantId),
      ),
    )
    .where(
      scopeCondition(ctx, {
        tenantId: prospects.tenantId,
        branchId: prospects.branchId,
        assignedUserId: prospects.assignedUserId,
        deletedAt: prospects.deletedAt,
      }),
    )
    .groupBy(prospectProducts.productId)
    .as("ic");

  const offset = (filters.page - 1) * filters.pageSize;

  const [rows, [totalRow]] = await Promise.all([
    db
      .select({
        id: products.id,
        name: products.name,
        brand: products.brand,
        model: products.model,
        year: products.year,
        price: products.price,
        description: products.description,
        type: products.type,
        photoUpdatedAt: products.photoUpdatedAt,
        isActive: products.isActive,
        interestedCount: sql<number>`coalesce(${interested.count}, 0)`,
      })
      .from(products)
      .leftJoin(interested, eq(interested.productId, products.id))
      .where(where)
      .orderBy(desc(products.isActive), asc(products.name), asc(products.id))
      .limit(filters.pageSize)
      .offset(offset),
    db.select({ total: count() }).from(products).where(where),
  ]);

  return {
    items: rows,
    total: totalRow?.total ?? 0,
    page: filters.page,
    pageSize: filters.pageSize,
  };
}

/** Brands already in the catalog: the form offers them instead of retyping ("Italika", "italika"). */
export async function listProductBrands(ctx: TenantContext): Promise<string[]> {
  const rows = await db
    .selectDistinct({ brand: products.brand })
    .from(products)
    .where(and(eq(products.tenantId, ctx.tenantId), isNotNull(products.brand)))
    .orderBy(asc(products.brand));
  return rows.flatMap((r) => r.brand ?? []);
}
