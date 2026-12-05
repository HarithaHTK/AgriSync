import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma, User } from "../generated/prisma/client.js";
import { type ImportPreviewDto, type ImportResultDto, readImportCsv, toPreview } from "../common/import.js";
import { toIso } from "../consumption/consumption.rollup.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { CreateTraderDto, TraderDealsDto, TraderDto, TraderRelationName, UpdateTraderDto } from "./dto/trader.dto.js";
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

  async create(seller: User, dto: CreateTraderDto): Promise<TraderDto> {
    await this.assertNameFree(seller, dto.name);
    const t = await this.prisma.trader.create({
      data: {
        ownerId: seller.id,
        name: dto.name,
        phone: dto.phone ?? null,
        email: dto.email ?? null,
        location: dto.location ?? null,
        notes: dto.notes ?? null,
      },
    });
    return this.one(seller, t.id);
  }

  async update(seller: User, id: string, dto: UpdateTraderDto): Promise<TraderDto> {
    const t = await this.prisma.trader.findFirst({ where: { id, ownerId: seller.id } });
    if (!t) throw new NotFoundException("Trader not found.");
    if (dto.name !== undefined && dto.name.toLowerCase() !== t.name.toLowerCase()) {
      await this.assertNameFree(seller, dto.name, id);
      // A trader known only by name is matched to suppliers' pieces by that name; renaming would lose them.
      if (!t.userId && (await this.hasDeals(seller, t))) {
        throw new BadRequestException("Suppliers' pieces on your orders use this name, so it can't be renamed. Edit the pieces instead.");
      }
    }
    await this.prisma.trader.update({ where: { id }, data: dto });
    return this.one(seller, id);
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

  private async checkImport(seller: User, csv: string) {
    const { rows, warnings } = readImportCsv(csv, TRADER_COLUMNS, TRADER_REQUIRED);
    const emails = [...new Set(rows.map((r) => (r.values.email ?? "").trim().toLowerCase()).filter(Boolean))];
    const [traders, users] = await Promise.all([
      this.prisma.trader.findMany({ where: { ownerId: seller.id }, select: { name: true, userId: true } }),
      emails.length
        ? this.prisma.user.findMany({ where: { email: { in: emails } }, select: { id: true, email: true, role: true, firstName: true, lastName: true } })
        : Promise.resolve([]),
    ]);
    const checked = checkTraderRows(
      rows,
      traders.map((t) => t.name),
      new Set(traders.map((t) => t.userId).filter((x): x is string => !!x)),
      new Map(users.map((u) => [u.email.toLowerCase(), { id: u.id, role: u.role, name: fullName(u) }])),
      seller.id,
    );
    return { checked, warnings };
  }

  /** Validates a traders CSV without saving anything. */
  async previewImport(seller: User, csv: string): Promise<ImportPreviewDto> {
    const { checked, warnings } = await this.checkImport(seller, csv);
    return toPreview(TRADER_COLUMNS, checked, warnings);
  }

  /** Re-validates the CSV and saves the accepted rows in one go. */
  async importCsv(seller: User, csv: string): Promise<ImportResultDto> {
    const { checked } = await this.checkImport(seller, csv);
    const accepted = checked.flatMap((c) => (c.ok ? [c.value] : []));
    if (!accepted.length) throw new BadRequestException("No valid rows to import. Fix the rejected rows and upload again.");
    await this.prisma.trader.createMany({ data: accepted.map((v) => ({ ownerId: seller.id, ...v })) });
    return { imported: accepted.length, skipped: checked.length - accepted.length };
  }
}
