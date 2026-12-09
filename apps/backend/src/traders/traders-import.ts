import { type Checked, pick } from "../common/import.js";
import type { CsvRow } from "../common/csv.js";

export const TRADER_COLUMNS = ["name", "phone", "email", "location", "notes"] as const;
export const TRADER_REQUIRED = ["name", "email"] as const;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface TraderImportValue {
  name: string;
  phone: string | null;
  email: string;
  location: string | null;
  notes: string | null;
  /** The AgriSync user with this email, when there is one. */
  userId: string | null;
  /** The placeholder someone already added for this email, when there is one. */
  placeholderId: string | null;
}

type Known = { id: string; name: string };

/**
 * Validates trader CSV rows against the owner's existing traders (case-insensitive names). Every row needs an email:
 * an AgriSync user's email links the trader to them, a placeholder's email links it to that placeholder, and any other
 * email adds a new placeholder. Existing names, people already in the list and repeats within the file are rejected.
 */
export function checkTraderRows(
  rows: CsvRow[],
  existingNames: string[],
  linkedIds: Set<string>,
  usersByEmail: Map<string, Known & { role: string }>,
  placeholdersByEmail: Map<string, Known>,
  owner: { id: string; email: string },
): Checked<TraderImportValue>[] {
  const taken = new Set(existingNames.map((n) => n.toLowerCase()));
  const seenAt = new Map<string, number>();
  const emailAt = new Map<string, number>();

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
    if (!email) reasons.push("Email is required.");
    else if (email.length > 254 || !EMAIL.test(email)) reasons.push(`'${values.email}' isn't a valid email address.`);
    if (location.length > 100) reasons.push("Location must be at most 100 characters.");
    if (notes.length > 500) reasons.push("Notes must be at most 500 characters.");

    const user = email ? usersByEmail.get(email) : undefined;
    const placeholder = email && !user ? placeholdersByEmail.get(email) : undefined;
    const known = user ?? placeholder;
    if (email && email === owner.email.toLowerCase()) reasons.push("That email is your own account.");
    else if (known && linkedIds.has(known.id)) reasons.push(`${known.name} (${email}) is already in your traders.`);
    else if (email && emailAt.has(email)) reasons.push(`Same email as row ${emailAt.get(email)} in this file.`);

    if (name && !seenAt.has(name.toLowerCase())) seenAt.set(name.toLowerCase(), row.line);
    if (email && !emailAt.has(email)) emailAt.set(email, row.line);
    if (reasons.length) return { line: row.line, values, ok: false, reasons };

    const rowNotes: string[] = [];
    if (user) rowNotes.push(`Linked to ${user.name}, an AgriSync ${user.role.toLowerCase()}.`);
    else if (placeholder) rowNotes.push(`Linked to ${placeholder.name}, a trader someone already added (not on AgriSync yet).`);
    else rowNotes.push("Not on AgriSync yet: added as a placeholder.");
    return {
      line: row.line,
      values,
      ok: true,
      notes: rowNotes,
      value: {
        name,
        phone: phone || null,
        email,
        location: location || null,
        notes: notes || null,
        userId: user?.id ?? null,
        placeholderId: placeholder?.id ?? null,
      },
    };
  });
}
