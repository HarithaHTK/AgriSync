import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, type User } from "../generated/prisma/client.js";
import { type ImportPreviewDto, type ImportResultDto, readImportCsv, toPreview } from "../common/import.js";
import { toIso } from "../consumption/consumption.rollup.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type {
  CreateTraderDto,
  LinkTraderDto,
  SellerDetailsDto,
  TraderDealsDto,
  TraderDto,
  TraderLookupDto,
  TraderMatchDto,
  TraderRelationName,
  UpdateTraderDto,
} from "./dto/trader.dto.js";
import { checkTraderRows, TRADER_COLUMNS, TRADER_REQUIRED } from "./traders-import.js";

type Party = { id: string; firstName: string; lastName: string; email: string; role: User["role"] };
/**
 * One deal with a counterparty: one of the seller's traders (off-market deals and pieces linked to a trader), an
 * AgriSync user (party), or a supplier entered by name only.
 */
type Deal = { side: "bought" | "sold"; traderId: string | null; party: Party | null; name: string; amount: number | null; date: Date };

const PARTY = { select: { id: true, firstName: true, lastName: true, email: true, role: true } } as const;
const fullName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`.trim();
const money = (n: number) => Math.round(n * 100) / 100;
const emptyDeals = (): TraderDealsDto => ({ deals: 0, amount: 0, amountIncomplete: false });
const isUniqueViolation = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

/** Accounts that can be found and added as traders. */
const LISTED_ROLES = ["BUYER", "SELLER", "SUPPLIER"] as const;
const SEARCH_LIMIT = 10;
const MATCH_USER = { id: true, firstName: true, lastName: true, email: true, role: true } as const;
type MatchUser = { id: string; firstName: string; lastName: string; email: string; role: User["role"] };
type MatchPlaceholder = { id: string; name: string; email: string; location: string | null };

/** Why a new trader with this email can't be added, and what to do instead. */
const matchMessage = (m: TraderMatchDto) =>
  m.traderId
    ? `${m.name} (${m.email}) is already in your traders.`
    : m.kind === "USER"
      ? `${m.name} (${m.email}) is already on AgriSync. Add them instead.`
      : `${m.email} is already used by ${m.name}, a trader someone added who isn't on AgriSync yet. ` +
        "You can't add a new trader with this email, but you can add that one if it's the same person.";

type TraderRow = Prisma.TraderGetPayload<{ include: { user: { select: { role: true } } } }>;

/**
 * A seller's traders: everyone they buy stock from or sell stock to. AgriSync users they dealt with are kept in the
 * list automatically; suppliers' pieces entered by name match (or add) a trader by name. Every query is scoped to
 * the seller.
 */
@Injectable()
export class TradersService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Every deal the seller made. Bought: stock purchases from offers, off-market purchases for stock, suppliers'
   * pieces of their orders, and supplies on their stock demands. Sold: their orders (market and off-market) and stock other sellers bought from their
   * offers. Requests that became orders or pieces are counted there.
   */
  private async deals(db: Prisma.TransactionClient, seller: User): Promise<Deal[]> {
    const [purchases, pieces, orders, sales, trades, supplies] = await Promise.all([
      db.offerRequest.findMany({
        where: { requesterId: seller.id, forStock: true, status: "ACCEPTED" },
        select: { quantity: true, unitPrice: true, date: true, poster: PARTY },
      }),
      db.orderPiece.findMany({
        where: { status: { not: "CANCELLED" }, order: { sellerId: seller.id, status: { not: "CANCELLED" } } },
        select: { quantity: true, unitPrice: true, date: true, supplierName: true, traderId: true, supplierUser: PARTY },
      }),
      db.sellerOrder.findMany({
        where: { sellerId: seller.id, status: { not: "CANCELLED" } },
        select: {
          request: { select: { quantity: true, unitPrice: true, date: true, buyer: PARTY } },
          traderId: true,
          quantity: true,
          unitPrice: true,
          date: true,
          trader: { select: { name: true } },
        },
      }),
      db.offerRequest.findMany({
        where: { posterId: seller.id, status: "ACCEPTED", supplyRequestId: null },
        select: { quantity: true, unitPrice: true, date: true, requester: PARTY },
      }),
      db.tradeRequest.findMany({
        where: { sellerId: seller.id, direction: "BUY", forStock: true, status: "ACCEPTED" },
        select: { traderId: true, quantity: true, unitPrice: true, date: true, trader: { select: { name: true } } },
      }),
      // Supplies on the seller's own stock demands (added by hand, from the market, or from linked requests).
      db.supply.findMany({
        where: { userId: seller.id, status: { not: "CANCELLED" } },
        select: { traderId: true, supplierName: true, quantity: true, unitPrice: true, date: true, request: { select: { seller: PARTY } } },
      }),
    ]);
    return [
      ...purchases.map((r) => ({ side: "bought" as const, traderId: null, party: r.poster, name: fullName(r.poster), amount: r.quantity.toNumber() * r.unitPrice.toNumber(), date: r.date })),
      ...pieces.map((p) => ({
        side: "bought" as const,
        traderId: p.traderId,
        party: p.supplierUser,
        name: p.supplierUser ? fullName(p.supplierUser) : p.supplierName,
        amount: p.unitPrice ? p.quantity.toNumber() * p.unitPrice.toNumber() : null,
        date: p.date,
      })),
      ...orders.map((o) =>
        o.request
          ? {
              side: "sold" as const,
              traderId: null,
              party: o.request.buyer,
              name: fullName(o.request.buyer),
              amount: o.request.quantity.toNumber() * o.request.unitPrice.toNumber(),
              date: o.request.date,
            }
          : {
              side: "sold" as const,
              traderId: o.traderId,
              party: null,
              name: o.trader?.name ?? "",
              amount: (o.quantity?.toNumber() ?? 0) * (o.unitPrice?.toNumber() ?? 0),
              date: o.date ?? new Date(0),
            },
      ),
      ...trades.map((t) => ({
        side: "bought" as const,
        traderId: t.traderId,
        party: null,
        name: t.trader.name,
        amount: t.unitPrice ? t.quantity.toNumber() * t.unitPrice.toNumber() : null,
        date: t.date,
      })),
      ...supplies.map((s) => ({
        side: "bought" as const,
        traderId: s.traderId,
        party: s.request?.seller ?? null,
        name: s.request ? fullName(s.request.seller) : s.supplierName,
        amount: s.unitPrice ? s.quantity.toNumber() * s.unitPrice.toNumber() : null,
        date: s.date,
      })),
      ...sales.map((r) => ({ side: "sold" as const, traderId: null, party: r.requester, name: fullName(r.requester), amount: r.quantity.toNumber() * r.unitPrice.toNumber(), date: r.date })),
    ];
  }

  /** Adds traders the seller dealt with who aren't in the list yet. Idempotent. */
  private async sync(seller: User, deals: Deal[]): Promise<void> {
    const parties = new Map<string, Party>();
    const names = new Map<string, string>();
    for (const d of deals) {
      if (d.traderId) continue; // Already one of the seller's traders.
      if (d.party) parties.set(d.party.id, d.party);
      else if (d.name.trim() && !names.has(d.name.trim().toLowerCase())) names.set(d.name.trim().toLowerCase(), d.name.trim());
    }
    if (!parties.size && !names.size) return;
    const existing = await this.prisma.trader.findMany({ where: { ownerId: seller.id }, select: { userId: true, name: true } });
    const linked = new Set(existing.map((t) => t.userId).filter(Boolean));
    const named = new Set(existing.map((t) => t.name.toLowerCase()));
    const data: Prisma.TraderCreateManyInput[] = [];
    for (const p of parties.values()) {
      if (!linked.has(p.id)) data.push({ ownerId: seller.id, userId: p.id, name: fullName(p), email: p.email });
    }
    for (const [key, name] of names) {
      if (!named.has(key)) data.push({ ownerId: seller.id, name });
    }
    if (data.length) await this.prisma.trader.createMany({ data, skipDuplicates: true });
  }

  /** Deal totals per trader: by trader, else by linked user, else by name (for suppliers entered by name). */
  private summarize(traders: TraderRow[], deals: Deal[]) {
    const byUser = new Map(traders.filter((t) => t.userId).map((t) => [t.userId!, t.id]));
    const byName = new Map<string, string>();
    for (const t of traders) if (!byName.has(t.name.toLowerCase())) byName.set(t.name.toLowerCase(), t.id);
    const stats = new Map<string, { bought: TraderDealsDto; sold: TraderDealsDto; last: Date | null }>();
    for (const d of deals) {
      const id = d.traderId ?? (d.party ? byUser.get(d.party.id) : byName.get(d.name.trim().toLowerCase()));
      if (!id) continue;
      const s = stats.get(id) ?? { bought: emptyDeals(), sold: emptyDeals(), last: null };
      const side = s[d.side];
      side.deals++;
      if (d.amount === null) side.amountIncomplete = true;
      else side.amount += d.amount;
      if (!s.last || d.date > s.last) s.last = d.date;
      stats.set(id, s);
    }
    return stats;
  }

  private toDto(t: TraderRow, s?: { bought: TraderDealsDto; sold: TraderDealsDto; last: Date | null }): TraderDto {
    const bought = s?.bought ?? emptyDeals();
    const sold = s?.sold ?? emptyDeals();
    const relation: TraderRelationName = bought.deals && sold.deals ? "BOTH" : bought.deals ? "SUPPLIER" : sold.deals ? "BUYER" : "NONE";
    return {
      id: t.id,
      name: t.name,
      phone: t.phone,
      email: t.email,
      location: t.location,
      notes: t.notes,
      userId: t.userId,
      placeholderId: t.placeholderId,
      role: t.user?.role ?? null,
      relation,
      bought: { ...bought, amount: money(bought.amount) },
      sold: { ...sold, amount: money(sold.amount) },
      lastDealOn: s?.last ? toIso(s.last) : null,
      createdAt: t.createdAt.toISOString(),
    };
  }

  /** The seller's traders with what they bought and sold with each, most recent deal first, then by name. */
  async list(seller: User): Promise<TraderDto[]> {
    const deals = await this.deals(this.prisma, seller);
    await this.sync(seller, deals);
    const traders = await this.prisma.trader.findMany({ where: { ownerId: seller.id }, include: { user: { select: { role: true } } } });
    const stats = this.summarize(traders, deals);
    return traders
      .map((t) => this.toDto(t, stats.get(t.id)))
      .sort((a, b) => (b.lastDealOn ?? "").localeCompare(a.lastDealOn ?? "") || a.name.localeCompare(b.name));
  }

  private async one(seller: User, id: string): Promise<TraderDto> {
    return (await this.list(seller)).find((t) => t.id === id)!;
  }

  private async assertNameFree(seller: User, name: string, exceptId?: string) {
    const clash = await this.prisma.trader.findFirst({
      where: { ownerId: seller.id, name: { equals: name, mode: "insensitive" }, ...(exceptId ? { id: { not: exceptId } } : {}) },
      select: { id: true },
    });
    if (clash) throw new ConflictException("You already have a trader with this name.");
  }

  /**
   * Adds someone who isn't on AgriSync yet, as a new placeholder for their email. An email that's already someone's
   * (an AgriSync user, or a placeholder another user added) is a 409 carrying who it is: add that one with link().
   */
  async create(owner: User, dto: CreateTraderDto): Promise<TraderDto> {
    await this.assertEmailFree(owner, dto.email);
    await this.assertNameFree(owner, dto.name);
    try {
      const t = await this.prisma.$transaction(async (tx) => {
        const p = await tx.placeholderTrader.create({
          data: { email: dto.email, name: dto.name, phone: dto.phone ?? null, location: dto.location ?? null, createdById: owner.id },
        });
        return tx.trader.create({
          data: {
            ownerId: owner.id,
            placeholderId: p.id,
            name: dto.name,
            phone: dto.phone ?? null,
            email: dto.email,
            location: dto.location ?? null,
            notes: dto.notes ?? null,
          },
        });
      });
      return this.one(owner, t.id);
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException("Someone just added a trader with this email. Search for them and add that one.");
      throw e;
    }
  }

  async update(owner: User, id: string, dto: UpdateTraderDto): Promise<TraderDto> {
    const t = await this.prisma.trader.findFirst({ where: { id, ownerId: owner.id } });
    if (!t) throw new NotFoundException("Trader not found.");
    if (dto.name !== undefined && dto.name.toLowerCase() !== t.name.toLowerCase()) {
      await this.assertNameFree(owner, dto.name, id);
      // A trader known only by name is matched to suppliers' pieces by that name; renaming would lose them.
      if (!t.userId && (await this.hasDeals(owner, t))) {
        throw new BadRequestException("Suppliers' pieces on your orders use this name, so it can't be renamed. Edit the pieces instead.");
      }
    }
    const emailChanged = dto.email !== undefined && dto.email !== (t.email ?? "").toLowerCase();
    if (emailChanged && (t.userId || t.placeholderId)) {
      throw new BadRequestException("Their email is how they're linked, so it can't be changed. Add the right person as a new trader instead.");
    }
    if (!emailChanged) {
      await this.prisma.trader.update({ where: { id }, data: { ...dto, email: undefined } });
      return this.one(owner, id);
    }
    // A trader known only by name gets an email: they become a placeholder, like a new trader.
    await this.assertEmailFree(owner, dto.email!);
    try {
      await this.prisma.$transaction(async (tx) => {
        const p = await tx.placeholderTrader.create({
          data: {
            email: dto.email!,
            name: dto.name ?? t.name,
            phone: dto.phone !== undefined ? dto.phone : t.phone,
            location: dto.location !== undefined ? dto.location : t.location,
            createdById: owner.id,
          },
        });
        await tx.trader.update({ where: { id }, data: { ...dto, placeholderId: p.id } });
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException("Someone just added a trader with this email. Search for them and add that one.");
      throw e;
    }
    return this.one(owner, id);
  }

  /** Adds an AgriSync user or an existing placeholder to the owner's traders. */
  async link(owner: User, dto: LinkTraderDto): Promise<TraderDto> {
    if (!!dto.userId === !!dto.placeholderId) throw new BadRequestException("Choose one person to add.");
    let data: { userId?: string; placeholderId?: string; name: string; email: string; phone?: string | null; location?: string | null };
    if (dto.userId) {
      if (dto.userId === owner.id) throw new BadRequestException("You can't add yourself as a trader.");
      const u = await this.prisma.user.findFirst({
        where: { id: dto.userId, role: { in: [...LISTED_ROLES] }, suspendedAt: null },
        select: MATCH_USER,
      });
      if (!u) throw new NotFoundException("That AgriSync user wasn't found.");
      if (await this.prisma.trader.findFirst({ where: { ownerId: owner.id, userId: u.id }, select: { id: true } })) {
        throw new ConflictException(`${fullName(u)} is already in your traders.`);
      }
      data = { userId: u.id, name: fullName(u), email: u.email };
    } else {
      const p = await this.prisma.placeholderTrader.findUnique({ where: { id: dto.placeholderId } });
      if (!p) throw new NotFoundException("That trader wasn't found. They may have just joined AgriSync: search again.");
      if (await this.prisma.trader.findFirst({ where: { ownerId: owner.id, placeholderId: p.id }, select: { id: true } })) {
        throw new ConflictException(`${p.name} is already in your traders.`);
      }
      data = { placeholderId: p.id, name: p.name, email: p.email, phone: p.phone, location: p.location };
    }
    // A trader the owner knows only by this name becomes this person.
    const sameName = await this.prisma.trader.findFirst({
      where: { ownerId: owner.id, name: { equals: data.name, mode: "insensitive" } },
      select: { id: true, userId: true, placeholderId: true, phone: true, location: true },
    });
    try {
      if (sameName) {
        if (sameName.userId || sameName.placeholderId) {
          throw new ConflictException(`You already have another trader named ${data.name}. Rename that one first.`);
        }
        await this.prisma.trader.update({
          where: { id: sameName.id },
          data: { ...data, phone: sameName.phone ?? data.phone, location: sameName.location ?? data.location },
        });
        return this.one(owner, sameName.id);
      }
      const t = await this.prisma.trader.create({ data: { ownerId: owner.id, ...data } });
      return this.one(owner, t.id);
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException(`${data.name} is already in your traders.`);
      throw e;
    }
  }

  /** AgriSync users (buyers, sellers, suppliers) and placeholders whose name or email contains the search. */
  async search(owner: User, q: string): Promise<TraderMatchDto[]> {
    const words = q.split(/\s+/).filter(Boolean);
    const [users, placeholders] = await Promise.all([
      this.prisma.user.findMany({
        where: {
          role: { in: [...LISTED_ROLES] },
          suspendedAt: null,
          id: { not: owner.id },
          AND: words.map((w) => ({
            OR: [
              { firstName: { contains: w, mode: "insensitive" as const } },
              { lastName: { contains: w, mode: "insensitive" as const } },
              { email: { contains: w, mode: "insensitive" as const } },
            ],
          })),
        },
        select: MATCH_USER,
        orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
        take: SEARCH_LIMIT,
      }),
      this.prisma.placeholderTrader.findMany({
        where: { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] },
        select: { id: true, name: true, email: true, location: true },
        orderBy: { name: "asc" },
        take: SEARCH_LIMIT,
      }),
    ]);
    return this.toMatches(owner, users, placeholders);
  }

  /** Who already has this email: an AgriSync user, a placeholder, or nobody. */
  async lookup(owner: User, email: string): Promise<TraderLookupDto> {
    return { match: await this.findByEmail(owner, email) };
  }

  private async findByEmail(owner: User, email: string): Promise<TraderMatchDto | null> {
    const user = await this.prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" }, role: { in: [...LISTED_ROLES] } },
      select: MATCH_USER,
    });
    if (user) return (await this.toMatches(owner, [user], []))[0];
    const p = await this.prisma.placeholderTrader.findUnique({ where: { email }, select: { id: true, name: true, email: true, location: true } });
    return p ? (await this.toMatches(owner, [], [p]))[0] : null;
  }

  private async toMatches(owner: User, users: MatchUser[], placeholders: MatchPlaceholder[]): Promise<TraderMatchDto[]> {
    const mine = users.length || placeholders.length
      ? await this.prisma.trader.findMany({
          where: {
            ownerId: owner.id,
            OR: [{ userId: { in: users.map((u) => u.id) } }, { placeholderId: { in: placeholders.map((p) => p.id) } }],
          },
          select: { id: true, userId: true, placeholderId: true },
        })
      : [];
    const byUser = new Map(mine.filter((t) => t.userId).map((t) => [t.userId!, t.id]));
    const byPlaceholder = new Map(mine.filter((t) => t.placeholderId).map((t) => [t.placeholderId!, t.id]));
    return [
      ...users.map((u) => ({
        kind: "USER" as const,
        id: u.id,
        name: fullName(u),
        email: u.email,
        role: u.role as TraderMatchDto["role"],
        location: null,
        traderId: byUser.get(u.id) ?? null,
      })),
      ...placeholders.map((p) => ({
        kind: "PLACEHOLDER" as const,
        id: p.id,
        name: p.name,
        email: p.email,
        role: null,
        location: p.location,
        traderId: byPlaceholder.get(p.id) ?? null,
      })),
    ];
  }

  /** New traders' emails must be nobody's yet: not the owner's, not an AgriSync user's, not a placeholder's. */
  private async assertEmailFree(owner: User, email: string) {
    if (email === owner.email.toLowerCase()) throw new BadRequestException("That's your own email.");
    const match = await this.findByEmail(owner, email);
    if (match) throw new ConflictException({ statusCode: 409, error: "Conflict", message: matchMessage(match), match });
  }

  // ---- Sellers who sent the owner supply requests ----

  /** Sellers and suppliers the owner may look up: those who've sent them at least one supply request. */
  async sellerDetails(owner: User, sellerId: string): Promise<SellerDetailsDto> {
    const seller = await this.prisma.user.findFirst({
      where: { id: sellerId, role: { in: ["SELLER", "SUPPLIER"] }, sentRequests: { some: { buyerId: owner.id } } },
      select: { id: true, firstName: true, lastName: true, email: true, createdAt: true },
    });
    if (!seller) throw new NotFoundException("Seller not found.");
    const [byStatus, delivered, trader] = await Promise.all([
      this.prisma.supplyRequest.groupBy({ by: ["status"], where: { sellerId, buyerId: owner.id }, _count: { _all: true } }),
      this.prisma.sellerOrder.count({ where: { sellerId, status: "DELIVERED", request: { buyerId: owner.id } } }),
      this.prisma.trader.findFirst({ where: { ownerId: owner.id, userId: sellerId }, select: { id: true } }),
    ]);
    const count = (st: string) => byStatus.find((g) => g.status === st)?._count._all ?? 0;
    return {
      id: seller.id,
      firstName: seller.firstName,
      lastName: seller.lastName,
      email: seller.email,
      memberSince: seller.createdAt.toISOString(),
      requests: {
        total: byStatus.reduce((n, g) => n + g._count._all, 0),
        pending: count("PENDING"),
        accepted: count("ACCEPTED"),
        rejected: count("REJECTED"),
        delivered,
      },
      traderId: trader?.id ?? null,
    };
  }

  private async hasDeals(seller: User, t: { id: string }): Promise<boolean> {
    const found = (await this.list(seller)).find((x) => x.id === t.id);
    return !!found && found.relation !== "NONE";
  }

  /** Removes a trader you have no deals with (ones you dealt with would only come back). */
  async remove(seller: User, id: string): Promise<void> {
    const t = await this.prisma.trader.findFirst({ where: { id, ownerId: seller.id }, select: { id: true } });
    if (!t) throw new NotFoundException("Trader not found.");
    if (await this.hasDeals(seller, t)) {
      throw new BadRequestException("You've traded with them, so they stay in your traders. Edit their details instead.");
    }
    const [orders, requests] = await Promise.all([
      this.prisma.sellerOrder.count({ where: { traderId: id } }),
      this.prisma.tradeRequest.count({ where: { traderId: id } }),
    ]);
    if (orders || requests) {
      throw new BadRequestException("You have off-market orders or requests with them, so they stay in your traders.");
    }
    await this.prisma.trader.delete({ where: { id } });
  }

  // ---- CSV import ----

  private async checkImport(owner: User, csv: string) {
    const { rows, warnings } = readImportCsv(csv, TRADER_COLUMNS, TRADER_REQUIRED);
    const emails = [...new Set(rows.map((r) => (r.values.email ?? "").trim().toLowerCase()).filter(Boolean))];
    const [traders, users, placeholders] = await Promise.all([
      this.prisma.trader.findMany({ where: { ownerId: owner.id }, select: { name: true, userId: true, placeholderId: true } }),
      emails.length
        ? this.prisma.user.findMany({
            where: { email: { in: emails, mode: "insensitive" }, role: { in: [...LISTED_ROLES] } },
            select: { id: true, email: true, role: true, firstName: true, lastName: true },
          })
        : Promise.resolve([]),
      emails.length
        ? this.prisma.placeholderTrader.findMany({ where: { email: { in: emails } }, select: { id: true, email: true, name: true } })
        : Promise.resolve([]),
    ]);
    const checked = checkTraderRows(
      rows,
      traders.map((t) => t.name),
      new Set(traders.flatMap((t) => [t.userId, t.placeholderId]).filter((x): x is string => !!x)),
      new Map(users.map((u) => [u.email.toLowerCase(), { id: u.id, role: u.role, name: fullName(u) }])),
      new Map(placeholders.map((p) => [p.email, { id: p.id, name: p.name }])),
      owner,
    );
    return { checked, warnings };
  }

  /** Validates a traders CSV without saving anything. */
  async previewImport(owner: User, csv: string): Promise<ImportPreviewDto> {
    const { checked, warnings } = await this.checkImport(owner, csv);
    return toPreview(TRADER_COLUMNS, checked, warnings);
  }

  /** Re-validates the CSV and saves the accepted rows in one go, adding placeholders for new emails. */
  async importCsv(owner: User, csv: string): Promise<ImportResultDto> {
    const { checked } = await this.checkImport(owner, csv);
    const accepted = checked.flatMap((c) => (c.ok ? [c.value] : []));
    if (!accepted.length) throw new BadRequestException("No valid rows to import. Fix the rejected rows and upload again.");
    try {
      await this.prisma.$transaction(async (tx) => {
        for (const v of accepted) {
          let placeholderId = v.placeholderId;
          if (!v.userId && !placeholderId) {
            placeholderId = (
              await tx.placeholderTrader.create({
                data: { email: v.email, name: v.name, phone: v.phone, location: v.location, createdById: owner.id },
                select: { id: true },
              })
            ).id;
          }
          await tx.trader.create({ data: { ownerId: owner.id, ...v, placeholderId } });
        }
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException("Someone just added one of these traders. Upload the file again to re-check it.");
      throw e;
    }
    return { imported: accepted.length, skipped: checked.length - accepted.length };
  }
}
