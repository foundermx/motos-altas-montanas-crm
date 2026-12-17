import "server-only";

import { and, eq, isNull, sql } from "drizzle-orm";

import { db } from "@/db/client";
import type { PipelineStageCategory } from "@/db/schema/catalogs";
import { interactions } from "@/db/schema/interactions";
import {
  prospects,
  type CreditStatus,
  type LeadTemperature,
  type PaymentInstrument,
  type PaymentMethod,
} from "@/db/schema/prospects";
import { AppError } from "@/lib/errors/app-error";
import type { TenantContext } from "@/lib/tenant/types";

import { getProspectOrThrow } from "./get-prospect-or-throw";
import {
  canDeleteProspectNow,
  manualDeleteAvailableAt,
  tenantProspectDeleteAfterMonths,
} from "../services/prospect-retention";
import { prospectLastActivityAt, prospectPastActivityAt } from "./prospect-activity";

export type ProspectDetail = {
  id: string;
  folio: number;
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
  productId: string | null;
  temperature: LeadTemperature;
  expectedPurchaseDate: string | null;
  paymentMethod: PaymentMethod | null;
  paymentInstrument: PaymentInstrument | null;
  financingCompanyId: string | null;
  creditStatus: CreditStatus | null;
  hasDownPayment: boolean;
  lostReason: string | null;
  lostAt: Date | null;
  notes: string | null;
  lastContactAt: Date | null;
  stageChangedAt: Date;
  convertedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  /** Latest of edits, contacts and follow-ups (drives the deletion rules). */
  /** Last thing that already happened (shown as "Última actividad"). */
  lastActivityAt: Date;
  /** When a manager may delete it (tenant's inactivity minimum) and whether that is already true. */
  deleteAvailableAt: Date;
  deletableNow: boolean;
  isConverted: boolean;
  /** At least one logged interaction (leaving Nuevo needs one). */
  hasInteractions: boolean;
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
  financingCompany: { id: string; label: string } | null;
  /** Motos of interest, principal first (several only for cash purchases). */
  products: ProspectProductLine[];
};

export type ProspectProductLine = {
  id: string;
  name: string;
  brand: string | null;
  model: string | null;
  isActive: boolean;
  quantity: number;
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
      folio: true,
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
      productId: true,
      temperature: true,
      expectedPurchaseDate: true,
      paymentMethod: true,
      paymentInstrument: true,
      financingCompanyId: true,
      creditStatus: true,
      hasDownPayment: true,
      lostReason: true,
      lostAt: true,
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
      financingCompany: { columns: { id: true, label: true } },
      product: { columns: { id: true, name: true, brand: true, model: true, isActive: true } },
      productLines: {
        columns: { quantity: true, position: true },
        orderBy: (l, { asc }) => [asc(l.position)],
        with: {
          product: { columns: { id: true, name: true, brand: true, model: true, isActive: true } },
        },
      },
    },
  });
  if (!row) throw AppError.notFound("Prospecto");

  // Core select (relational `extras` would re-alias the follow-ups subquery to the root table).
  const [activity] = await db
    .select({
      lastActivityAt: sql<string>`${prospectPastActivityAt}`,
      retentionActivityAt: sql<string>`${prospectLastActivityAt}`,
      // Nested `sql` keeps the table names (see prospect-activity.ts): flat, the subquery compared
      // `interactions` with itself and a prospect never had interactions, blocking it in Nuevo.
      hasInteractions: sql<boolean>`${sql`exists (select 1 from ${interactions} where ${interactions.tenantId} = ${prospects.tenantId} and ${interactions.prospectId} = ${prospects.id} and ${interactions.deletedAt} is null)`}`,
    })
    .from(prospects)
    .where(and(eq(prospects.id, prospectId), eq(prospects.tenantId, ctx.tenantId)));
  const lastActivityAt = new Date(activity?.lastActivityAt ?? row.updatedAt);
  // Deletion still counts a pending follow-up as keeping the lead alive (ADR 012).
  const retentionActivityAt = new Date(activity?.retentionActivityAt ?? row.updatedAt);
  const deleteAfterMonths = tenantProspectDeleteAfterMonths(ctx.tenant.settings);

  return {
    id: row.id,
    folio: row.folio,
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
    productId: row.productId,
    temperature: row.temperature,
    expectedPurchaseDate: row.expectedPurchaseDate,
    paymentMethod: row.paymentMethod,
    paymentInstrument: row.paymentInstrument,
    financingCompanyId: row.financingCompanyId,
    creditStatus: row.creditStatus,
    hasDownPayment: row.hasDownPayment,
    lostReason: row.lostReason,
    lostAt: row.lostAt,
    notes: row.notes,
    lastContactAt: row.lastContactAt,
    stageChangedAt: row.stageChangedAt,
    convertedAt: row.convertedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    lastActivityAt,
    deleteAvailableAt: manualDeleteAvailableAt(retentionActivityAt, deleteAfterMonths),
    deletableNow: canDeleteProspectNow(retentionActivityAt, deleteAfterMonths, new Date()),
    isConverted: row.stage.category === "converted",
    hasInteractions: activity?.hasInteractions ?? false,
    stage: row.stage,
    branch: row.branch,
    assignedUser: row.assignedUser,
    createdBy: row.createdBy,
    contactMethod: row.contactMethod,
    source: row.source,
    financingCompany: row.financingCompany,
    // Legacy rows without lines fall back to the principal moto (one unit).
    products:
      row.productLines.length > 0
        ? row.productLines.map((l) => ({ ...l.product, quantity: l.quantity }))
        : row.product
          ? [{ ...row.product, quantity: 1 }]
          : [],
  };
}
