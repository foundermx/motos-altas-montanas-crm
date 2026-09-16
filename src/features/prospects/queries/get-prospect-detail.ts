import "server-only";

import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/db/client";
import type { PipelineStageCategory } from "@/db/schema/catalogs";
import { prospects } from "@/db/schema/prospects";
import { AppError } from "@/lib/errors/app-error";
import type { TenantContext } from "@/lib/tenant/types";

import { getProspectOrThrow } from "./get-prospect-or-throw";

export type ProspectDetail = {
  id: string;
  tenantId: string;
  branchId: string;
  assignedUserId: string | null;
  stageId: string;
  firstName: string;
  lastName: string | null;
  phone: string | null;
  email: string | null;
  contactMethodId: string | null;
  sourceId: string | null;
  notes: string | null;
  lastContactAt: Date | null;
  stageChangedAt: Date;
  convertedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  stage: {
    id: string;
    name: string;
    color: string;
    category: PipelineStageCategory;
    isActive: boolean;
  };
  branch: { id: string; name: string };
  assignedUser: { id: string; name: string; email: string; image: string | null } | null;
  createdBy: { id: string; name: string } | null;
  contactMethod: { id: string; label: string; color: string | null } | null;
  source: { id: string; label: string; color: string | null } | null;
  /** Products of interest; the primary one first. */
  products: {
    id: string;
    name: string;
    brand: string | null;
    model: string | null;
    isPrimary: boolean;
  }[];
};

/**
 * Full prospect for the detail page. Scope is enforced first by `getProspectOrThrow`;
 * the relational load is then restricted again by tenant + soft delete.
 */
export async function getProspectDetail(
  ctx: TenantContext,
  prospectId: string,
): Promise<ProspectDetail> {
  await getProspectOrThrow(ctx, prospectId);

  const row = await db.query.prospects.findFirst({
    where: and(
      eq(prospects.id, prospectId),
      eq(prospects.tenantId, ctx.tenantId),
      isNull(prospects.deletedAt),
    ),
    columns: {
      id: true,
      tenantId: true,
      branchId: true,
      assignedUserId: true,
      stageId: true,
      firstName: true,
      lastName: true,
      phone: true,
      email: true,
      contactMethodId: true,
      sourceId: true,
      notes: true,
      lastContactAt: true,
      stageChangedAt: true,
      convertedAt: true,
      createdAt: true,
      updatedAt: true,
    },
    with: {
      stage: { columns: { id: true, name: true, color: true, category: true, isActive: true } },
      branch: { columns: { id: true, name: true } },
      assignedUser: { columns: { id: true, name: true, email: true, image: true } },
      createdBy: { columns: { id: true, name: true } },
      contactMethod: { columns: { id: true, label: true, color: true } },
      source: { columns: { id: true, label: true, color: true } },
      products: {
        columns: { isPrimary: true, createdAt: true },
        with: { product: { columns: { id: true, name: true, brand: true, model: true } } },
      },
    },
  });
  if (!row) throw AppError.notFound("Prospecto");

  const products = [...row.products]
    .sort(
      (a, b) =>
        Number(b.isPrimary) - Number(a.isPrimary) || a.createdAt.getTime() - b.createdAt.getTime(),
    )
    .map((pp) => ({
      id: pp.product.id,
      name: pp.product.name,
      brand: pp.product.brand,
      model: pp.product.model,
      isPrimary: pp.isPrimary,
    }));

  return {
    id: row.id,
    tenantId: row.tenantId,
    branchId: row.branchId,
    assignedUserId: row.assignedUserId,
    stageId: row.stageId,
    firstName: row.firstName,
    lastName: row.lastName,
    phone: row.phone,
    email: row.email,
    contactMethodId: row.contactMethodId,
    sourceId: row.sourceId,
    notes: row.notes,
    lastContactAt: row.lastContactAt,
    stageChangedAt: row.stageChangedAt,
    convertedAt: row.convertedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    stage: row.stage,
    branch: row.branch,
    assignedUser: row.assignedUser,
    createdBy: row.createdBy,
    contactMethod: row.contactMethod,
    source: row.source,
    products,
  };
}
