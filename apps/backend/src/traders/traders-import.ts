import { type Checked, pick } from "../common/import.js";
import type { CsvRow } from "../common/csv.js";

export const TRADER_COLUMNS = ["name", "phone", "email", "location", "notes"] as const;
export const TRADER_REQUIRED = ["name"] as const;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface TraderImportValue {
  name: string;
  phone: string | null;
  email: string | null;
  location: string | null;
  notes: string | null;
  /** The AgriSync user with this email, when there is one (and they're not already in the list). */
  userId: string | null;
}

/**
 * Validates trader CSV rows against the seller's existing traders (case-insensitive names). Existing names and repeats
 * within the file are rejected. An email that belongs to an AgriSync user links the trader to them, unless that user
 * is already in the list.
 */
export function checkTraderRows(
  rows: CsvRow[],
  existingNames: string[],
  linkedUserIds: Set<string>,
  usersByEmail: Map<string, { id: string; role: string; name: string }>,
  ownerId: string,
): Checked<TraderImportValue>[] {
  const taken = new Set(existingNames.map((n) => n.toLowerCase()));
  const seenAt = new Map<string, number>();
  const linkedInFile = new Map<string, number>();

  return rows.map((row) => {
    const values = pick(row, TRADER_COLUMNS);
    const reasons: string[] = [];
    const { name, phone, location, notes } = values;
    const email = values.email.toLowerCase();

    if (!name) reasons.push("Trader name is required.");
    else if (name.length > 100) reasons.push("Trader name must be at most 100 characters.");
    else if (taken.has(name.toLowerCase())) reasons.push(`You already have a trader named '${name}'.`);
    else if (seenAt.has(name.toLowerCase())) reasons.push(`Duplicate of row ${seenAt.get(name.toLowerCase())} in this file.`);

    if (phone.length > 30) reasons.push("Phone must be at most 30 characters.");
    if (email && (email.length > 254 || !EMAIL.test(email))) reasons.push(`'${values.email}' isn't a valid email address.`);
    if (location.length > 100) reasons.push("Location must be at most 100 characters.");
    if (notes.length > 500) reasons.push("Notes must be at most 500 characters.");

    const user = email ? usersByEmail.get(email) : undefined;
    if (user && user.id === ownerId) reasons.push("That email is your own account.");
    else if (user && linkedUserIds.has(user.id)) reasons.push(`${user.name} (${email}) is already in your traders.`);
    else if (user && linkedInFile.has(user.id)) reasons.push(`Same AgriSync user as row ${linkedInFile.get(user.id)} in this file.`);

    if (name && !seenAt.has(name.toLowerCase())) seenAt.set(name.toLowerCase(), row.line);
    if (user && !linkedInFile.has(user.id)) linkedInFile.set(user.id, row.line);
    if (reasons.length) return { line: row.line, values, ok: false, reasons };

    const rowNotes: string[] = [];
    if (user) rowNotes.push(`Linked to ${user.name}, an AgriSync ${user.role.toLowerCase()}.`);
    if (!phone && !email) rowNotes.push("No phone or email.");
    return {
      line: row.line,
      values,
      ok: true,
      notes: rowNotes,
      value: {
        name,
        phone: phone || null,
        email: email || null,
        location: location || null,
        notes: notes || null,
        userId: user?.id ?? null,
      },
    };
  });
}
