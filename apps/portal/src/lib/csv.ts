/** Quotes a CSV cell when needed (commas, quotes, newlines). */
const cell = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** Rows of cells → CSV text (CRLF line endings, as spreadsheets expect). */
export const toCsv = (rows: string[][]) => rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";

/** Saves a Blob as a file in the browser. */
export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Saves CSV text with a BOM so Excel opens UTF-8 (e.g. "–", "×", "&") correctly. */
export const downloadCsv = (filename: string, text: string) =>
  downloadBlob(filename, new Blob(["﻿", text], { type: "text/csv;charset=utf-8" }));
