import type { CsvRow } from "../common/csv.js";
import { type Checked, pick } from "../common/import.js";
import type { User } from "../generated/prisma/client.js";
import { checkTraderCells, type KnownTrader } from "./trader-resolve.js";

export const TRADER_COLUMNS = ["name", "email", "phone", "location", "products", "notes"] as const;
export const TRADER_REQUIRED = ["name", "email"] as const;

export interface TraderImportValue {
  name: string;
  email: string;
  phone: string | null;
  location: string | null;
  products: string | null;
  notes: string | null;
}

const LIMITS: [keyof TraderImportValue, string, number][] = [
  ["location", "Location", 100],
  ["products", "Products", 200],
  ["notes", "Notes", 500],
];

/** Validates a traders CSV: name and email required; an email already in your list (or twice in the file) is rejected. */
export function checkTraderRows(
  rows: CsvRow[],
  owner: Pick<User, "email">,
  known: Map<string, KnownTrader>,
  savedEmails: Set<string>,
  savedUsers: Set<string>,
): Checked<TraderImportValue>[] {
  const seen = new Map<string, number>();
  const inFile = new Map<string, number>();
  return rows.map((row) => {
    const values = pick(row, TRADER_COLUMNS);
    // Reuse the trader-cell checks (same rules as the trader columns of order and request uploads).
    const cells = { trader_name: values.name, trader_email: values.email, trader_phone: values.phone };
    const { reasons, note, email } = checkTraderCells(cells, owner, known, seen, row.line);
    for (const [key, label, max] of LIMITS) if ((values[key] ?? "").length > max) reasons.push(`${label} must be at most ${max} characters.`);
    const user = known.get(email);
    if (email && (savedEmails.has(email) || (user && savedUsers.has(user.id)))) reasons.push("Already in your traders.");
    else if (email && inFile.has(email)) reasons.push(`Same email as row ${inFile.get(email)}.`);
    if (email && !inFile.has(email)) inFile.set(email, row.line);
    if (reasons.length) return { line: row.line, values, ok: false, reasons };
    return {
      line: row.line,
      values,
      ok: true,
      notes: note ? [note.replace(": they're added to your traders, and you can invite them", ": you can invite them")] : [],
      value: {
        name: values.name.trim(),
        email,
        phone: values.phone || null,
        location: values.location || null,
        products: values.products || null,
        notes: values.notes || null,
      },
    };
  });
}
