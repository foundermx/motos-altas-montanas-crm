"use client";

import { StatusBadge } from "@/components/shared/status-badge";
import type { LeadTemperature } from "@/db/schema/prospects";

import { useTemperatureLabels } from "./temperature-labels-provider";

export function TemperatureBadge({
  temperature,
  size,
}: {
  temperature: LeadTemperature;
  size?: "sm" | "md";
}) {
  const t = useTemperatureLabels()[temperature];
  return <StatusBadge label={t.label} color={t.color} size={size} />;
}
