import { BadRequestException } from "@nestjs/common";
import { ApiProperty, ApiPropertyOptional, ApiSchema } from "@nestjs/swagger";
import { IsString, MaxLength, MinLength } from "class-validator";
import { type CsvRow, parseCsv } from "./csv.js";

export const MAX_IMPORT_ROWS = 1000;
export const MAX_IMPORT_BYTES = 1_048_576; // 1 MB of CSV text

@ApiSchema({ name: "CsvImportRequest", description: "The CSV file's text (UTF-8). Max 1 MB and 1,000 data rows." })
export class ImportCsvDto {
  @ApiProperty({ example: "name,category,unit,description\nUrea,Fertilizer,kg,\n" })
  @MaxLength(MAX_IMPORT_BYTES, { message: "The file is too large (max 1 MB)." })
  @MinLength(1, { message: "The file is empty." })
  @IsString({ message: "The file is empty." })
  csv: string;
}

@ApiSchema({
  name: "CsvImportRow",
  description: "One CSV row after validation. `messages` are reasons when REJECTED, notes when ACCEPTED.",
})
export class ImportRowDto {
  @ApiProperty({ example: 2, description: "Line number as shown in a spreadsheet (the header is line 1)." })
  line: number;

  @ApiProperty({ type: "object", additionalProperties: { type: "string" }, example: { name: "Urea", unit: "kg" } })
  values: Record<string, string>;

  @ApiProperty({ enum: ["ACCEPTED", "REJECTED"] })
  status: "ACCEPTED" | "REJECTED";

  @ApiProperty({ type: [String], example: ["New category 'Seeds' will be created"] })
  messages: string[];
}

@ApiSchema({ name: "CsvImportPreview" })
export class ImportPreviewDto {
  @ApiProperty({ type: [String], description: "The columns this import reads, in template order." })
  columns: string[];

  @ApiProperty({ type: [ImportRowDto] })
  rows: ImportRowDto[];

  @ApiProperty()
  acceptedCount: number;

  @ApiProperty()
  rejectedCount: number;

  @ApiProperty({ type: [String], description: "File-level notes, e.g. ignored extra columns." })
  warnings: string[];
}

@ApiSchema({ name: "CsvImportResult" })
export class ImportResultDto {
  @ApiProperty({ description: "Rows saved." })
  imported: number;

  @ApiProperty({ description: "Rejected rows that were not saved." })
  skipped: number;

  @ApiPropertyOptional({ type: [String], description: "Categories created along the way." })
  createdCategories?: string[];

  @ApiPropertyOptional({ type: [String], description: "Products created along the way." })
  createdProducts?: string[];

  @ApiPropertyOptional({ description: "Existing entries that were replaced (e.g. a product's price on a day)." })
  replaced?: number;
}

/** One validated row: either a reason list (rejected) or a value to save plus notes (accepted). */
export type Checked<T> =
  | { line: number; values: Record<string, string>; ok: true; value: T; notes: string[] }
  | { line: number; values: Record<string, string>; ok: false; reasons: string[] };

/** Parses the file and checks it has the required columns and a sane number of rows (else 400). */
export function readImportCsv(csv: string, columns: readonly string[], required: readonly string[]) {
  const { headers, rows } = parseCsv(csv);
  if (!headers.length) throw new BadRequestException("The file is empty. Download the template to see the format.");
  const missing = required.filter((c) => !headers.includes(c));
  if (missing.length) {
    throw new BadRequestException(
      `Missing column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}. The first row must be the header: ${columns.join(",")}.`,
    );
  }
  if (!rows.length) throw new BadRequestException("The file has a header but no data rows.");
  if (rows.length > MAX_IMPORT_ROWS) {
    throw new BadRequestException(`Too many rows (${rows.length}). Upload at most ${MAX_IMPORT_ROWS} rows at a time.`);
  }
  const extra = headers.filter((h) => h && !columns.includes(h));
  const warnings = extra.length ? [`Ignored column${extra.length > 1 ? "s" : ""}: ${extra.join(", ")}.`] : [];
  return { rows, warnings };
}

/** Keeps only the known columns, in template order. */
export const pick = (row: CsvRow, columns: readonly string[]) =>
  Object.fromEntries(columns.map((c) => [c, row.values[c] ?? ""]));

export function toPreview<T>(columns: readonly string[], checked: Checked<T>[], warnings: string[]): ImportPreviewDto {
  const rows: ImportRowDto[] = checked.map((c) => ({
    line: c.line,
    values: c.values,
    status: c.ok ? "ACCEPTED" : "REJECTED",
    messages: c.ok ? c.notes : c.reasons,
  }));
  const acceptedCount = checked.filter((c) => c.ok).length;
  return { columns: [...columns], rows, acceptedCount, rejectedCount: rows.length - acceptedCount, warnings };
}
