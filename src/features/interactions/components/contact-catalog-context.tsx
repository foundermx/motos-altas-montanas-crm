"use client";

import { createContext, useContext, type ReactNode } from "react";

import type { StageOption } from "@/features/catalogs/queries/get-catalog-options";

export type ContactCatalog = {
  types: { id: string; label: string }[];
  /** `stageId`: "Lleva a la etapa"; a Nuevo stage marks an attempt without contact. */
  outcomes: { id: string; label: string; stageId: string | null }[];
  stages: StageOption[];
  timeZone: string;
};

const ContactCatalogContext = createContext<ContactCatalog>({
  types: [],
  outcomes: [],
  stages: [],
  timeZone: "UTC",
});

/** Types, outcomes and stages for `ContactForm`. Set once per page instead of on every item. */
export function ContactCatalogProvider({
  catalog,
  children,
}: {
  catalog: ContactCatalog;
  children: ReactNode;
}) {
  return <ContactCatalogContext value={catalog}>{children}</ContactCatalogContext>;
}

export function useContactCatalog(): ContactCatalog {
  return useContext(ContactCatalogContext);
}
