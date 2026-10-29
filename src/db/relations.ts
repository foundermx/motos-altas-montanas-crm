import { relations } from "drizzle-orm";

import { activityLogs } from "./schema/activity-logs";
import { accounts, sessions, users } from "./schema/auth";
import { branches } from "./schema/branches";
import { catalogItems, pipelineStages } from "./schema/catalogs";
import { followUps } from "./schema/follow-ups";
import { interactions } from "./schema/interactions";
import { memberships } from "./schema/memberships";
import { products } from "./schema/products";
import { prospectProducts, prospects } from "./schema/prospects";
import { tenants } from "./schema/tenants";

export const usersRelations = relations(users, ({ many }) => ({
  sessions: many(sessions),
  accounts: many(accounts),
  memberships: many(memberships),
  assignedProspects: many(prospects, { relationName: "assignedUser" }),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));

export const accountsRelations = relations(accounts, ({ one }) => ({
  user: one(users, { fields: [accounts.userId], references: [users.id] }),
}));

export const tenantsRelations = relations(tenants, ({ many }) => ({
  memberships: many(memberships),
  branches: many(branches),
  products: many(products),
  pipelineStages: many(pipelineStages),
  catalogItems: many(catalogItems),
  prospects: many(prospects),
  prospectLines: many(prospectProducts),
}));

export const membershipsRelations = relations(memberships, ({ one }) => ({
  tenant: one(tenants, { fields: [memberships.tenantId], references: [tenants.id] }),
  user: one(users, { fields: [memberships.userId], references: [users.id] }),
  branch: one(branches, { fields: [memberships.branchId], references: [branches.id] }),
}));

export const branchesRelations = relations(branches, ({ one, many }) => ({
  tenant: one(tenants, { fields: [branches.tenantId], references: [tenants.id] }),
  memberships: many(memberships),
  prospects: many(prospects),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  tenant: one(tenants, { fields: [products.tenantId], references: [tenants.id] }),
  prospects: many(prospects),
}));

export const pipelineStagesRelations = relations(pipelineStages, ({ one, many }) => ({
  tenant: one(tenants, { fields: [pipelineStages.tenantId], references: [tenants.id] }),
  prospects: many(prospects),
}));

export const catalogItemsRelations = relations(catalogItems, ({ one }) => ({
  tenant: one(tenants, { fields: [catalogItems.tenantId], references: [tenants.id] }),
}));

export const prospectsRelations = relations(prospects, ({ one, many }) => ({
  tenant: one(tenants, { fields: [prospects.tenantId], references: [tenants.id] }),
  branch: one(branches, { fields: [prospects.branchId], references: [branches.id] }),
  assignedUser: one(users, {
    fields: [prospects.assignedUserId],
    references: [users.id],
    relationName: "assignedUser",
  }),
  createdBy: one(users, {
    fields: [prospects.createdByUserId],
    references: [users.id],
    relationName: "createdBy",
  }),
  stage: one(pipelineStages, { fields: [prospects.stageId], references: [pipelineStages.id] }),
  contactMethod: one(catalogItems, {
    fields: [prospects.contactMethodId],
    references: [catalogItems.id],
    relationName: "contactMethod",
  }),
  source: one(catalogItems, {
    fields: [prospects.sourceId],
    references: [catalogItems.id],
    relationName: "source",
  }),
  product: one(products, { fields: [prospects.productId], references: [products.id] }),
  financingCompany: one(catalogItems, {
    fields: [prospects.financingCompanyId],
    references: [catalogItems.id],
    relationName: "financingCompany",
  }),
  productLines: many(prospectProducts),
  interactions: many(interactions),
  followUps: many(followUps),
}));

export const prospectProductsRelations = relations(prospectProducts, ({ one }) => ({
  prospect: one(prospects, {
    fields: [prospectProducts.prospectId],
    references: [prospects.id],
  }),
  product: one(products, { fields: [prospectProducts.productId], references: [products.id] }),
}));

export const interactionsRelations = relations(interactions, ({ one }) => ({
  prospect: one(prospects, { fields: [interactions.prospectId], references: [prospects.id] }),
  user: one(users, { fields: [interactions.userId], references: [users.id] }),
  type: one(catalogItems, {
    fields: [interactions.typeId],
    references: [catalogItems.id],
    relationName: "interactionType",
  }),
  outcome: one(catalogItems, {
    fields: [interactions.outcomeId],
    references: [catalogItems.id],
    relationName: "interactionOutcome",
  }),
}));

export const followUpsRelations = relations(followUps, ({ one }) => ({
  prospect: one(prospects, { fields: [followUps.prospectId], references: [prospects.id] }),
  assignedUser: one(users, {
    fields: [followUps.assignedUserId],
    references: [users.id],
    relationName: "followUpAssignee",
  }),
  createdBy: one(users, {
    fields: [followUps.createdByUserId],
    references: [users.id],
    relationName: "followUpCreator",
  }),
  type: one(catalogItems, {
    fields: [followUps.typeId],
    references: [catalogItems.id],
    relationName: "followUpType",
  }),
}));

export const activityLogsRelations = relations(activityLogs, ({ one }) => ({
  tenant: one(tenants, { fields: [activityLogs.tenantId], references: [tenants.id] }),
  actor: one(users, { fields: [activityLogs.actorUserId], references: [users.id] }),
  branch: one(branches, { fields: [activityLogs.branchId], references: [branches.id] }),
}));
