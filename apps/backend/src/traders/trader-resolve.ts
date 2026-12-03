import type { Prisma, Role, User } from "../generated/prisma/client.js";

/** What an email is on AgriSync right now. */
export interface KnownTrader {
  id: string;
  role: Role | null;
  firstName: string;
  lastName: string;
}

type Db = Pick<Prisma.TransactionClient, "user" | "traderContact">;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const isEmail = (s: string) => s.length <= 254 && EMAIL.test(s);
export const normalizeEmail = (s: string) => s.trim().toLowerCase();

/** Users (registered or placeholders) for these emails, keyed by lowercased email. */
export async function lookupTraders(db: Pick<Db, "user">, emails: Iterable<string>): Promise<Map<string, KnownTrader>> {
  const list = [...new Set([...emails].map(normalizeEmail).filter(Boolean))];
  if (!list.length) return new Map();
  const users = await db.user.findMany({
    where: { email: { in: list } },
    select: { id: true, email: true, role: true, firstName: true, lastName: true },
  });
  return new Map(users.map((u) => [u.email, { id: u.id, role: u.role, firstName: u.firstName, lastName: u.lastName }]));
}

const ROLE_LABEL: Record<Role, string> = { BUYER: "buyer", SELLER: "seller", SUPPLIER: "supplier", ADMIN: "admin" };

/**
 * Checks the trader_name / trader_email / trader_phone cells of an upload row. Returns reasons (rejected) or a note
 * saying who the row will be linked to. `seen` remembers new placeholders introduced earlier in the same file.
 */
export function checkTraderCells(
  values: Record<string, string>,
  owner: Pick<User, "email">,
  known: Map<string, KnownTrader>,
  seen: Map<string, number>,
  line: number,
): { reasons: string[]; note?: string; email: string } {
  const reasons: string[] = [];
  const email = normalizeEmail(values.trader_email ?? "");
  const name = (values.trader_name ?? "").trim();
  if (!name) reasons.push("Trader name is required.");
  else if (name.length > 100) reasons.push("Trader name must be at most 100 characters.");
  if (!email) reasons.push("Trader email is required: it's how we link them to AgriSync.");
  else if (!isEmail(email)) reasons.push(`Trader email '${values.trader_email}' isn't a valid email address.`);
  else if (email === owner.email.toLowerCase()) reasons.push("Trader email is your own email.");
  if ((values.trader_phone ?? "").length > 30) reasons.push("Trader phone must be at most 30 characters.");

  const user = email ? known.get(email) : undefined;
  if (user?.role === "ADMIN") reasons.push("That email belongs to an AgriSync admin, not a trader.");
  if (reasons.length) return { reasons, email };

  let note: string;
  if (user?.role) note = `Linked to AgriSync ${ROLE_LABEL[user.role]} ${user.firstName} ${user.lastName}.`.replace(/\s+\./, ".");
  else if (user) note = `Linked to ${email} (not on AgriSync yet).`;
  else if (seen.has(email)) note = `Linked to new trader ${email} (from row ${seen.get(email)}).`;
  else {
    note = `${email} isn't on AgriSync yet: they're added to your traders, and you can invite them.`;
    seen.set(email, line);
  }
  return { reasons, note, email };
}

/** "Sunil Kumara Perera" → first "Sunil", last "Kumara Perera". */
function splitName(name: string): { firstName: string; lastName: string } {
  const [first, ...rest] = name.trim().split(/\s+/);
  return { firstName: first ?? "", lastName: rest.join(" ") };
}

/**
 * The AgriSync user for a trader's email: the registered user, an existing placeholder, or a new placeholder recorded
 * by `owner`. Also makes sure the trader is in the owner's Traders list (keeping anything the owner already saved).
 * Returns the user id. Callers have already rejected admin and own emails.
 */
export async function resolveTrader(
  db: Db,
  owner: Pick<User, "id">,
  t: { name: string; email: string; phone?: string | null },
): Promise<string> {
  const email = normalizeEmail(t.email);
  const user = await db.user.upsert({
    where: { email },
    update: {},
    create: { email, ...splitName(t.name), phone: t.phone || null, role: null, passwordHash: null, createdById: owner.id },
    select: { id: true },
  });
  await linkContact(db, owner.id, user.id, { name: t.name.trim(), email, phone: t.phone || null });
  return user.id;
}

/** Links (or creates) the owner's entry for this user: an entry already linked, then an unlinked one with the same email. */
export async function linkContact(
  db: Pick<Db, "traderContact">,
  ownerId: string,
  traderId: string,
  t: { name: string; email: string; phone: string | null },
): Promise<string> {
  const linked = await db.traderContact.findFirst({ where: { ownerId, traderId }, select: { id: true } });
  if (linked) return linked.id;
  const byEmail = await db.traderContact.findFirst({ where: { ownerId, traderId: null, email: t.email }, select: { id: true } });
  if (byEmail) {
    await db.traderContact.update({ where: { id: byEmail.id }, data: { traderId } });
    return byEmail.id;
  }
  const created = await db.traderContact.create({ data: { ownerId, traderId, ...t }, select: { id: true } });
  return created.id;
}
