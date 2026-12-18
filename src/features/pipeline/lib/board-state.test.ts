import { describe, expect, it } from "vitest";

import {
  computeDaysInStage,
  formatDaysInStage,
  isTerminalCategory,
  moveCard,
  moveColumn,
  type PipelineCard,
  type PipelineColumn,
} from "./board-state";

function card(id: string, over: Partial<PipelineCard> = {}): PipelineCard {
  return {
    id,
    fullName: `Prospecto ${id}`,
    folio: 1,
    temperature: "cold",
    phone: null,
    branchName: "Centro",
    assignedUserId: null,
    assignedUserName: null,
    primaryProductName: null,
    stageChangedAt: new Date("2026-09-01T00:00:00Z"),
    daysInStage: 3,
    hasOverdueFollowUp: false,
    nextFollowUpAt: null,
    hasDownPayment: false,
    paymentInstrument: null,
    hasContact: false,
    ...over,
  };
}

function column(id: string, prospects: PipelineCard[], total = prospects.length): PipelineColumn {
  return {
    id,
    name: id,
    color: "#000",
    category: "new",
    sortOrder: 0,
    isDefault: false,
    isActive: true,
    total,
    prospects,
  };
}

describe("computeDaysInStage", () => {
  const now = new Date("2026-09-15T12:00:00Z");

  it("counts calendar days, not 24-hour blocks", () => {
    expect(computeDaysInStage(new Date("2026-09-10T12:00:00Z"), now)).toBe(5);
    expect(computeDaysInStage("2026-09-14T13:00:00Z", now)).toBe(1);
    expect(computeDaysInStage("2026-09-15T01:00:00Z", now)).toBe(0);
  });

  it("uses the business time zone (47): yesterday 18:00 in Mexico is 1 day this morning", () => {
    const morning = new Date("2026-12-17T15:00:00Z"); // 9:00 in Mexico City
    const yesterdayEvening = new Date("2026-12-17T00:00:00Z"); // 16 dic 18:00 in Mexico City
    expect(computeDaysInStage(yesterdayEvening, morning, "America/Mexico_City")).toBe(1);
    expect(computeDaysInStage(yesterdayEvening, morning)).toBe(0); // same UTC day
  });

  it("never goes negative (clock skew / future timestamps)", () => {
    expect(computeDaysInStage(new Date("2026-09-16T00:00:00Z"), now)).toBe(0);
    expect(computeDaysInStage("not-a-date", now)).toBe(0);
  });

  it("formats a Spanish label", () => {
    expect(formatDaysInStage(0)).toBe("Hoy en etapa");
    expect(formatDaysInStage(1)).toBe("1 día en etapa");
    expect(formatDaysInStage(7)).toBe("7 días en etapa");
  });
});

describe("isTerminalCategory", () => {
  it("flags converted / not_interested only", () => {
    expect(isTerminalCategory("converted")).toBe(true);
    expect(isTerminalCategory("not_interested")).toBe(true);
    expect(isTerminalCategory("new")).toBe(false);
    expect(isTerminalCategory("follow_up")).toBe(false);
  });
});

describe("moveCard", () => {
  const board = [
    column("a", [card("1"), card("2")], 60),
    column("b", [card("3")]),
    column("c", []),
  ];

  it("moves the card to the top of the target column and updates totals", () => {
    const result = moveCard(board, "2", "b", { daysInStage: 0 });
    expect(result).not.toBeNull();
    const { columns, fromStageId } = result!;
    expect(fromStageId).toBe("a");
    expect(columns[0]!.prospects.map((p) => p.id)).toEqual(["1"]);
    expect(columns[0]!.total).toBe(59);
    expect(columns[1]!.prospects.map((p) => p.id)).toEqual(["2", "3"]);
    expect(columns[1]!.total).toBe(2);
    expect(columns[1]!.prospects[0]!.daysInStage).toBe(0);
    expect(columns[2]).toBe(board[2]); // untouched columns keep identity
  });

  it("does not mutate the input", () => {
    const snapshot = JSON.stringify(board);
    moveCard(board, "1", "c");
    expect(JSON.stringify(board)).toBe(snapshot);
  });

  it("returns null for same column, unknown card or unknown stage", () => {
    expect(moveCard(board, "1", "a")).toBeNull();
    expect(moveCard(board, "nope", "b")).toBeNull();
    expect(moveCard(board, "1", "zzz")).toBeNull();
  });

  it("is reversible (used to revert a failed optimistic move)", () => {
    const moved = moveCard(board, "3", "c")!;
    const reverted = moveCard(moved.columns, "3", moved.fromStageId)!;
    expect(reverted.columns.map((c) => [c.id, c.total, c.prospects.map((p) => p.id)])).toEqual(
      board.map((c) => [c.id, c.total, c.prospects.map((p) => p.id)]),
    );
  });
});

describe("moveColumn", () => {
  const board = [column("a", []), column("b", []), column("c", [])];

  it("moves a column to the position of the target", () => {
    expect(moveColumn(board, "a", "c")!.map((c) => c.id)).toEqual(["b", "c", "a"]);
    expect(moveColumn(board, "c", "a")!.map((c) => c.id)).toEqual(["c", "a", "b"]);
  });

  it("does not mutate the input", () => {
    const snapshot = board.map((c) => c.id);
    moveColumn(board, "a", "c");
    expect(board.map((c) => c.id)).toEqual(snapshot);
  });

  it("returns null for same position or unknown ids", () => {
    expect(moveColumn(board, "a", "a")).toBeNull();
    expect(moveColumn(board, "nope", "a")).toBeNull();
    expect(moveColumn(board, "a", "nope")).toBeNull();
  });
});
