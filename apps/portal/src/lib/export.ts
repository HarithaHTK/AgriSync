import { downloadBlob, downloadCsv, toCsv } from "./csv";

export type ExportFormat = "csv" | "xlsx" | "pdf";

export const EXPORT_FORMATS: { value: ExportFormat; label: string; icon: string; hint: string }[] = [
  { value: "csv", label: "CSV", icon: "pi pi-file", hint: "Plain text. Opens anywhere; re-uploadable where columns match the import template." },
  { value: "xlsx", label: "Excel (.xlsx)", icon: "pi pi-file-excel", hint: "Spreadsheet with number formats, a frozen header and totals." },
  { value: "pdf", label: "PDF", icon: "pi pi-file-pdf", hint: "Printable report (A4 landscape) with totals." },
];

export interface ExportColumn<T> {
  /** Header in Excel/PDF. */
  header: string;
  /** Header in CSV (snake_case, machine-friendly). */
  csvHeader: string;
  value: (row: T) => string | number | null;
  /** money → 2 decimals ("Rs." in PDF); number → up to 3 decimals. */
  type?: "text" | "number" | "money";
  /** Excel column width (characters). */
  width?: number;
}

export interface ExportSpec<T> {
  /** File name without extension, e.g. "agrisync-products-2026-11-29". */
  filename: string;
  /** Report title (PDF heading, Excel sheet title row). */
  title: string;
  /** Lines under the title, e.g. filters and generation time. */
  subtitle?: string[];
  /** Excel sheet name (max 31 chars). */
  sheetName: string;
  columns: ExportColumn<T>[];
  rows: T[];
  /** Columns to sum in a totals row (by csvHeader). */
  totals?: string[];
}

const money = new Intl.NumberFormat("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qty = new Intl.NumberFormat("en-LK", { maximumFractionDigits: 3 });

function displayValue<T>(c: ExportColumn<T>, v: string | number | null): string {
  if (v === null || v === "") return "";
  if (typeof v === "number") return c.type === "money" ? `Rs. ${money.format(v)}` : qty.format(v);
  return v;
}

function totalsFor<T>(spec: ExportSpec<T>): Map<string, number> {
  const sums = new Map<string, number>();
  for (const key of spec.totals ?? []) {
    const col = spec.columns.find((c) => c.csvHeader === key);
    if (!col) continue;
    const total = spec.rows.reduce((s, r) => s + (Number(col.value(r)) || 0), 0);
    sums.set(key, Math.round(total * 100) / 100);
  }
  return sums;
}

function exportCsv<T>(spec: ExportSpec<T>) {
  const rows = spec.rows.map((r) =>
    spec.columns.map((c) => {
      const v = c.value(r);
      if (v === null) return "";
      return typeof v === "number" ? (c.type === "money" ? v.toFixed(2) : String(v)) : v;
    }),
  );
  downloadCsv(`${spec.filename}.csv`, toCsv([spec.columns.map((c) => c.csvHeader), ...rows]));
}

async function exportXlsx<T>(spec: ExportSpec<T>) {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = "AgriSync";
  wb.created = new Date();
  const ws = wb.addWorksheet(spec.sheetName.slice(0, 31));

  // Title block, then the table starting below it.
  ws.addRow([spec.title]).font = { bold: true, size: 14 };
  for (const line of spec.subtitle ?? []) ws.addRow([line]).font = { color: { argb: "FF71717A" } };
  ws.addRow([]);
  const headerRow = ws.addRow(spec.columns.map((c) => c.header));
  headerRow.font = { bold: true };
  headerRow.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4F4F5" } };
    cell.border = { bottom: { style: "thin", color: { argb: "FFD4D4D8" } } };
  });
  ws.views = [{ state: "frozen", ySplit: headerRow.number }];

  for (const r of spec.rows) ws.addRow(spec.columns.map((c) => c.value(r) ?? ""));

  const sums = totalsFor(spec);
  if (sums.size) {
    const totalRow = ws.addRow(spec.columns.map((c, i) => (sums.has(c.csvHeader) ? sums.get(c.csvHeader)! : i === 0 ? "Total" : "")));
    totalRow.font = { bold: true };
    totalRow.eachCell((cell) => (cell.border = { top: { style: "thin", color: { argb: "FF71717A" } } }));
  }

  spec.columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    col.width = c.width ?? Math.max(10, c.header.length + 2);
    if (c.type === "money") col.numFmt = '"Rs." #,##0.00';
    else if (c.type === "number") col.numFmt = "#,##0.###";
  });
  ws.autoFilter = { from: { row: headerRow.number, column: 1 }, to: { row: headerRow.number, column: spec.columns.length } };

  const buffer = await wb.xlsx.writeBuffer();
  downloadBlob(
    `${spec.filename}.xlsx`,
    new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
  );
}

async function exportPdf<T>(spec: ExportSpec<T>) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const margin = 36;

  doc.setFont("helvetica", "bold").setFontSize(16).text(spec.title, margin, margin + 8);
  doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(113, 113, 122);
  (spec.subtitle ?? []).forEach((line, i) => doc.text(line, margin, margin + 26 + i * 12));
  doc.setTextColor(0);

  const sums = totalsFor(spec);
  const right = new Set(spec.columns.flatMap((c, i) => (c.type === "money" || c.type === "number" ? [i] : [])));
  autoTable(doc, {
    startY: margin + 26 + (spec.subtitle?.length ?? 0) * 12 + 6,
    margin: { left: margin, right: margin },
    head: [spec.columns.map((c) => c.header)],
    body: spec.rows.map((r) => spec.columns.map((c) => displayValue(c, c.value(r)))),
    foot: sums.size
      ? [spec.columns.map((c, i) => (sums.has(c.csvHeader) ? displayValue(c, sums.get(c.csvHeader)!) : i === 0 ? "Total" : ""))]
      : undefined,
    showFoot: "lastPage",
    styles: { fontSize: 8, cellPadding: 4, overflow: "linebreak" },
    headStyles: { fillColor: [244, 244, 245], textColor: [39, 39, 42], fontStyle: "bold" },
    footStyles: { fillColor: [244, 244, 245], textColor: [39, 39, 42], fontStyle: "bold" },
    alternateRowStyles: { fillColor: [250, 250, 250] },
    // Right-align numeric columns in the header and totals too, not just the body.
    didParseCell: (data) => {
      if (right.has(data.column.index)) data.cell.styles.halign = "right";
    },
    didDrawPage: () => {
      const page = doc.getNumberOfPages();
      const { width, height } = doc.internal.pageSize;
      doc.setFontSize(8).setTextColor(113, 113, 122);
      doc.text("AgriSync", margin, height - 16);
      doc.text(`Page ${page}`, width - margin, height - 16, { align: "right" });
      doc.setTextColor(0);
    },
  });
  doc.save(`${spec.filename}.pdf`);
}

/** Builds and downloads the file in the browser. Excel/PDF libraries load only when needed. */
export async function exportData<T>(format: ExportFormat, spec: ExportSpec<T>) {
  if (format === "csv") return exportCsv(spec);
  if (format === "xlsx") return exportXlsx(spec);
  return exportPdf(spec);
}

/** "2026-11-29" (local date) for file names. */
export const fileDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** "Generated 29 Nov 2026, 14:05". */
export const generatedAt = () =>
  `Generated ${new Date().toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}`;
