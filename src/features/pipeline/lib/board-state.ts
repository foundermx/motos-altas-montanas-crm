import { differenceInCalendarDays } from "date-fns";

import type { PipelineStageCategory } from "@/db/schema/catalogs";
import { inZone } from "@/lib/utils/time-zone";
import type { LeadTemperature, PaymentInstrument } from "@/db/schema/prospects";

/** Pure, serializable board model shared by the query (server) and the Kanban (client). */
export type PipelineCard = {
  id: string;
  fullName: string;
  folio: number;
  temperature: LeadTemperature;
  phone: string | null;
  branchName: string;
  assignedUserId: string | null;
  assignedUserName: string | null;
  primaryProductName: string | null;
  stageChangedAt: Date;
  daysInStage: number;
  hasOverdueFollowUp: boolean;
  nextFollowUpAt: Date | null;
  /** Sale data, so the board can explain a blocked conversion without a round-trip. */
  hasDownPayment: boolean;
  paymentInstrument: PaymentInstrument | null;
  /** At least one interaction with contact (every stage past Nuevo but cancelling needs one). */
  hasContact: boolean;
};

export type PipelineColumn = {
  id: string;
  name: string;
  color: string;
  category: PipelineStageCategory;
  sortOrder: number;
  isDefault: boolean;
  isActive: boolean;
  /** True count of prospects in the stage (cards are capped, see `PIPELINE_COLUMN_LIMIT`). */
  total: number;
  prospects: PipelineCard[];
};

/** Max cards loaded per column; the rest is reachable via "Ver todos". */
export const PIPELINE_COLUMN_LIMIT = 50;

const TERMINAL_CATEGORIES: readonly PipelineStageCategory[] = ["converted", "not_interested"];

/** Stages where a prospect's journey ends (won/lost): rendered muted in the board. */
export function isTerminalCategory(category: PipelineStageCategory): boolean {
  return TERMINAL_CATEGORIES.includes(category);
}

/** Whole days elapsed since the stage change (never negative; clock skew ⇒ 0). */
/**
 * Calendar days in the stage, in the business time zone (47): a change yesterday at 18:00 is
 * "1 día" this morning, not "Hoy" because 24 hours have not passed yet.
 */
export function computeDaysInStage(
  stageChangedAt: Date | string,
  now: Date = new Date(),
  timeZone = "UTC",
): number {
  const changed = typeof stageChangedAt === "string" ? new Date(stageChangedAt) : stageChangedAt;
  if (!Number.isFinite(changed.getTime())) return 0;
  return Math.max(0, differenceInCalendarDays(inZone(now, timeZone), inZone(changed, timeZone)));
}

export function formatDaysInStage(days: number): string {
  if (days <= 0) return "Hoy en etapa";
  if (days === 1) return "1 día en etapa";
  return `${days} días en etapa`;
}

export type MoveCardResult = { columns: PipelineColumn[]; fromStageId: string };

/**
 * Optimistic reducer for a stage change: removes the card from its column and inserts it at the
 * top of the target column, keeping `total` counters in sync. Returns null when nothing changes
 * (unknown card/stage or same column). Never mutates its input.
 */
export function moveCard(
  columns: PipelineColumn[],
  prospectId: string,
  toStageId: string,
  patch: Partial<PipelineCard> = {},
): MoveCardResult | null {
  const from = columns.find((c) => c.prospects.some((p) => p.id === prospectId));
  const to = columns.find((c) => c.id === toStageId);
  if (!from || !to || from.id === to.id) return null;

  const card = from.prospects.find((p) => p.id === prospectId)!;
  const moved: PipelineCard = { ...card, ...patch };

  const next = columns.map((c) => {
    if (c.id === from.id) {
      return {
        ...c,
        total: Math.max(0, c.total - 1),
        prospects: c.prospects.filter((p) => p.id !== prospectId),
      };
    }
    if (c.id === to.id) {
      return { ...c, total: c.total + 1, prospects: [moved, ...c.prospects] };
    }
    return c;
  });
  return { columns: next, fromStageId: from.id };
}

/**
 * Optimistic reducer for a stage reorder: moves the column with `activeId` to the position of
 * `overId`. Returns null when nothing changes (unknown id or same position). Never mutates.
 */
export function moveColumn(
  columns: PipelineColumn[],
  activeId: string,
  overId: string,
): PipelineColumn[] | null {
  const from = columns.findIndex((c) => c.id === activeId);
  const to = columns.findIndex((c) => c.id === overId);
  if (from === -1 || to === -1 || from === to) return null;
  const next = [...columns];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved!);
  return next;
}
