import { describe, expect, it } from "vitest";

import { csvCell, toCsv } from "../csv";

describe("csvCell", () => {
  it("quotes every field and doubles inner quotes", () => {
    expect(csvCell("Ana")).toBe('"Ana"');
    expect(csvCell('Ana "La Jefa"')).toBe('"Ana ""La Jefa"""');
    expect(csvCell("a,b\nc")).toBe('"a,b\nc"');
  });

  it("neutralizes spreadsheet formula injection", () => {
    for (const payload of ["=1+1", "+1", "-1", "@SUM(A1)", "\tx", "\rx"]) {
      expect(csvCell(payload)).toBe(`"'${payload}"`);
    }
    expect(csvCell("Etapa: Nuevo → Contactado")).toBe('"Etapa: Nuevo → Contactado"');
  });
});

describe("toCsv", () => {
  it("writes a BOM and CRLF-separated rows", () => {
    expect(
      toCsv([
        ["Fecha", "Usuario"],
        ["2026-01-01", "Ana"],
      ]),
    ).toBe('﻿"Fecha","Usuario"\r\n"2026-01-01","Ana"\r\n');
  });
});
