"use client";

import { createContext, useContext } from "react";

import { resolveTemperatureLabels, type TemperatureLabels } from "../prospect-labels";

const TemperatureLabelsContext = createContext<TemperatureLabels>(resolveTemperatureLabels({}));

/** Tenant's temperature names/colors for every client component below the dashboard layout. */
export function TemperatureLabelsProvider({
  labels,
  children,
}: {
  labels: TemperatureLabels;
  children: React.ReactNode;
}) {
  return (
    <TemperatureLabelsContext.Provider value={labels}>{children}</TemperatureLabelsContext.Provider>
  );
}

export function useTemperatureLabels(): TemperatureLabels {
  return useContext(TemperatureLabelsContext);
}
