"use client";

import { createContext, useContext, type ReactNode } from "react";

import type { SelectOption } from "@/components/shared/option-select";

const InteractionTypesContext = createContext<SelectOption[]>([]);

/**
 * Interaction types for completing a follow-up that has none: completing logs an interaction (47)
 * and its type is then chosen in the dialog. Set once per page instead of on every item.
 */
export function InteractionTypesProvider({
  types,
  children,
}: {
  types: SelectOption[];
  children: ReactNode;
}) {
  return <InteractionTypesContext value={types}>{children}</InteractionTypesContext>;
}

export function useInteractionTypes(): SelectOption[] {
  return useContext(InteractionTypesContext);
}
