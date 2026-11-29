/**
 * Minimal RFC 4180 CSV parsing for bulk imports (no dependency): quoted fields, "" escapes, commas and
 * newlines inside quotes, CRLF/LF, a UTF-8 BOM, and blank lines (skipped).
 */

export interface CsvRow {
  /** Line number as a spreadsheet shows it (header = 1). */
  line: number;
  /** Values keyed by normalized header; missing cells are "". */
  values: Record<string, string>;
}

export interface ParsedCsv {
  headers: string[];
  rows: CsvRow[];
}

/** "Unit Price " → "unit_price" (case, surrounding spaces and space-vs-underscore don't matter). */
export const normalizeHeader = (h: string) => h.trim().toLowerCase().replace(/[\s-]+/g, "_");

/** Splits CSV text into records (arrays of cells), each tagged with the line it starts on. */
function records(text: string): { line: number; cells: string[] }[] {
  const out: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let start = 1;
  const push = () => {
    cells.push(cell);
    cell = "";
  };
  const end = () => {
    push();
    if (cells.some((c) => c.trim() !== "")) out.push({ line: start, cells });
    cells = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else {
        if (ch === "\n") line++;
        cell += ch;
      }
    } else if (ch === '"' && cell.trim() === "") {
      cell = "";
      quoted = true;
    } else if (ch === ",") push();
    else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      end();
      line++;
      start = line;
    } else cell += ch;
  }
  if (cell !== "" || cells.length) end();
  return out;
}

export function parseCsv(text: string): ParsedCsv {
  const [head, ...body] = records(text.replace(/^﻿/, ""));
  if (!head) return { headers: [], rows: [] };
  const headers = head.cells.map(normalizeHeader);
  return {
    headers,
    rows: body.map(({ line, cells }) => ({
      line,
      values: Object.fromEntries(headers.map((h, i) => [h, (cells[i] ?? "").trim()])),
    })),
  };
}
