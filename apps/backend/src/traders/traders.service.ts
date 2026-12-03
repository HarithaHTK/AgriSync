import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { randomBytes } from "node:crypto";
import { type ImportPreviewDto, type ImportResultDto, readImportCsv, toPreview } from "../common/import.js";
import type { AppConfig } from "../config/configuration.js";
import { toIso } from "../consumption/consumption.rollup.js";
import { Prisma, type Role, type User } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type {
  CreateTraderDto,
  InvitePreviewDto,
  TraderDetailsDto,
  TraderDto,
  TraderInviteDto,
  TraderTab,
  UpdateTraderDto,
} from "./dto/trader.dto.js";
import { lookupTraders } from "./trader-resolve.js";
import { checkTraderRows, TRADER_COLUMNS, TRADER_REQUIRED } from "./traders-import.js";

const CONTACT_INCLUDE = {
  trader: { select: { id: true, role: true, createdAt: true, claimedAt: true } },
  _count: { select: { supplies: true } },
} as const satisfies Prisma.TraderContactInclude;
type ContactRow = Prisma.TraderContactGetPayload<{ include: typeof CONTACT_INCLUDE }>;

type DealUser = { id: string; firstName: string; lastName: string; email: string; phone: string | null; role: Role | null; createdAt: Date; claimedAt: Date | null };
interface Deals {
  count: number;
  last: Date | null;
}

const tabOf = (role: Role | null | undefined): TraderTab =>
  role === "BUYER" || role === "SELLER" || role === "SUPPLIER" ? role : "NOT_ON_AGRISYNC";
const memberSince = (u: { role: Role | null; createdAt: Date; claimedAt: Date | null } | null) =>
  u?.role ? (u.claimedAt ?? u.createdAt).toISOString() : null;
const later = (a: Date | null, b: Date | null) => (!a ? b : !b ? a : a > b ? a : b);
const isUniqueViolation = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

function contactDto(c: ContactRow, deals: Deals | undefined, lastSupply: Date | null): TraderDto {
  return {
    id: c.id,
    contactId: c.id,
    userId: c.traderId,
    tab: tabOf(c.trader?.role),
    name: c.name,
    email: c.email,
    phone: c.phone,
    location: c.location,
    products: c.products,
    notes: c.notes,
    invited: !!c.inviteToken,
    invitedAt: c.invitedAt?.toISOString() ?? null,
    deals: deals?.count ?? 0,
    lastDealDate: deals?.last ? toIso(deals.last) : null,
    supplyCount: c._count.supplies,
    lastSupplyDate: lastSupply ? toIso(lastSupply) : null,
    memberSince: memberSince(c.trader),
  };
}

function userDto(u: DealUser, deals: Deals): TraderDto {
  return {
    id: `user:${u.id}`,
    contactId: null,
    userId: u.id,
    tab: tabOf(u.role),
    name: `${u.firstName} ${u.lastName}`.trim(),
    email: u.email,
    phone: u.phone,
    location: null,
    products: null,
    notes: null,
    invited: false,
    invitedAt: null,
    deals: deals.count,
    lastDealDate: deals.last ? toIso(deals.last) : null,
    supplyCount: 0,
    lastSupplyDate: null,
    memberSince: memberSince(u),
  };
}

/**
 * Each user's Traders list: entries they saved (people they buy from or sell to, each linked by email to an AgriSync
 * user, registered or a placeholder) plus every AgriSync user they've dealt with. Every query is scoped to the owner.
 * Uploaded history belongs to whoever uploaded it: a supply request's seller, an offer request's requester.
 */
@Injectable()
export class TradersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  /** Deals with each counterparty: requests both ways, offer requests both ways, and pieces of the owner's orders. */
  private async deals(ownerId: string): Promise<Map<string, Deals>> {
    const [sold, bought, requested, posted, pieces] = await Promise.all([
      this.prisma.supplyRequest.groupBy({ by: ["buyerId"], where: { sellerId: ownerId }, _count: { _all: true }, _max: { date: true } }),
      this.prisma.supplyRequest.groupBy({ by: ["sellerId"], where: { buyerId: ownerId, imported: false }, _count: { _all: true }, _max: { date: true } }),
      this.prisma.offerRequest.groupBy({ by: ["posterId"], where: { requesterId: ownerId }, _count: { _all: true }, _max: { date: true } }),
      this.prisma.offerRequest.groupBy({ by: ["requesterId"], where: { posterId: ownerId, imported: false }, _count: { _all: true }, _max: { date: true } }),
      this.prisma.orderPiece.groupBy({
        by: ["supplierUserId"],
        where: { order: { sellerId: ownerId }, supplierUserId: { not: null } },
        _count: { _all: true },
        _max: { date: true },
      }),
    ]);
    const out = new Map<string, Deals>();
    const add = (id: string | null, count: number, last: Date | null) => {
      if (!id || id === ownerId) return;
      const d = out.get(id) ?? { count: 0, last: null };
      out.set(id, { count: d.count + count, last: later(d.last, last) });
    };
    for (const g of sold) add(g.buyerId, g._count._all, g._max.date);
    for (const g of bought) add(g.sellerId, g._count._all, g._max.date);
    for (const g of requested) add(g.posterId, g._count._all, g._max.date);
    for (const g of posted) add(g.requesterId, g._count._all, g._max.date);
    for (const g of pieces) add(g.supplierUserId, g._count._all, g._max.date);
    return out;
  }

  async list(owner: User): Promise<TraderDto[]> {
    const [contacts, deals, latest] = await Promise.all([
      this.prisma.traderContact.findMany({ where: { ownerId: owner.id }, include: CONTACT_INCLUDE }),
      this.deals(owner.id),
      this.prisma.supply.groupBy({
        by: ["supplierId"],
        where: { userId: owner.id, supplierId: { not: null }, status: { not: "CANCELLED" } },
        _max: { date: true },
      }),
    ]);
    const lastSupply = new Map(latest.map((g) => [g.supplierId, g._max.date]));
    const saved = new Set(contacts.flatMap((c) => (c.traderId ? [c.traderId] : [])));
    const unsaved = [...deals.keys()].filter((id) => !saved.has(id));
    const users = unsaved.length
      ? await this.prisma.user.findMany({
          where: { id: { in: unsaved }, role: { not: "ADMIN" } },
          select: { id: true, firstName: true, lastName: true, email: true, phone: true, role: true, createdAt: true, claimedAt: true },
        })
      : [];
    const rows = [
      ...contacts.map((c) => contactDto(c, c.traderId ? deals.get(c.traderId) : undefined, lastSupply.get(c.id) ?? null)),
      ...users.map((u) => userDto(u, deals.get(u.id)!)),
    ];
    return rows.sort((a, b) => a.name.localeCompare(b.name));
  }

  private async one(owner: User, id: string): Promise<TraderDto> {
    const row = await this.prisma.traderContact.findFirst({ where: { id, ownerId: owner.id }, include: CONTACT_INCLUDE });
    if (!row) throw new NotFoundException("Trader not found.");
    const [deals, latest] = await Promise.all([
      row.traderId ? this.deals(owner.id).then((d) => d.get(row.traderId!)) : undefined,
      this.prisma.supply.aggregate({ where: { supplierId: id, status: { not: "CANCELLED" } }, _max: { date: true } }),
    ]);
    return contactDto(row, deals, latest._max.date);
  }

  /** The AgriSync user for an email (a new placeholder if there's none). Admins and your own email aren't traders. */
  private async traderFor(owner: User, name: string, email: string, phone: string | null | undefined): Promise<string> {
    if (email === owner.email.toLowerCase()) throw new BadRequestException("That's your own email.");
    const existing = await this.prisma.user.findUnique({ where: { email }, select: { id: true, role: true } });
    if (existing?.role === "ADMIN") throw new BadRequestException("That email belongs to an AgriSync admin, not a trader.");
    if (existing) return existing.id;
    const [firstName, ...rest] = name.trim().split(/\s+/);
    const created = await this.prisma.user.upsert({
      where: { email },
      update: {},
      create: { email, firstName, lastName: rest.join(" "), phone: phone || null, createdById: owner.id },
      select: { id: true },
    });
    return created.id;
  }

  async create(owner: User, dto: CreateTraderDto): Promise<TraderDto | TraderInviteDto> {
    const { invite, ...fields } = dto;
    const traderId = await this.traderFor(owner, fields.name, fields.email, fields.phone);
    try {
      const row = await this.prisma.traderContact.create({ data: { ownerId: owner.id, traderId, ...fields } });
      const trader = await this.prisma.user.findUnique({ where: { id: traderId }, select: { role: true } });
      return invite && !trader?.role ? this.invite(owner, row.id) : this.one(owner, row.id);
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException("This trader is already in your list.");
      throw e;
    }
  }

  async update(owner: User, id: string, dto: UpdateTraderDto): Promise<TraderDto> {
    const row = await this.prisma.traderContact.findFirst({ where: { id, ownerId: owner.id } });
    if (!row) throw new NotFoundException("Trader not found.");
    // A new email may be someone else: relink, and an open invite link no longer fits.
    const relink = dto.email !== undefined && dto.email !== row.email;
    const traderId = relink ? await this.traderFor(owner, dto.name ?? row.name, dto.email!, dto.phone ?? row.phone) : undefined;
    try {
      await this.prisma.traderContact.update({
        where: { id },
        data: { ...dto, ...(relink ? { traderId, inviteToken: null, invitedAt: null } : {}) },
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException("Another entry in your list already has this email.");
      throw e;
    }
    return this.one(owner, id);
  }

  /** Records and supplies keep the trader's name; they're just no longer linked to an entry. */
  async remove(owner: User, id: string): Promise<void> {
    const { count } = await this.prisma.traderContact.deleteMany({ where: { id, ownerId: owner.id } });
    if (!count) throw new NotFoundException("Trader not found.");
  }

  /** Returns the trader's invite link, creating it the first time. */
  async invite(owner: User, id: string): Promise<TraderInviteDto> {
    const row = await this.prisma.traderContact.findFirst({ where: { id, ownerId: owner.id }, include: { trader: { select: { role: true } } } });
    if (!row) throw new NotFoundException("Trader not found.");
    if (row.trader?.role) throw new BadRequestException("This trader is already on AgriSync.");
    if (!row.email) throw new BadRequestException("Add the trader's email first: it's how their account is linked to you.");
    let token = row.inviteToken;
    if (!token) {
      token = randomBytes(24).toString("base64url");
      await this.prisma.traderContact.update({ where: { id }, data: { inviteToken: token, invitedAt: new Date() } });
    }
    const url = new URL("/register", this.config.get("portalUrl", { infer: true }));
    url.searchParams.set("invite", token);
    return { token, url: url.toString(), trader: await this.one(owner, id) };
  }

  /** Public: what the sign-up page shows for an unused invite link. */
  async previewInvite(token: string): Promise<InvitePreviewDto> {
    const row = await this.prisma.traderContact.findUnique({
      where: { inviteToken: token },
      include: { owner: { select: { firstName: true, lastName: true } }, trader: { select: { role: true } } },
    });
    if (!row || row.trader?.role) throw new NotFoundException("This invite link isn't valid any more.");
    return { inviterName: `${row.owner.firstName} ${row.owner.lastName}`, name: row.name, email: row.email };
  }

  // ---- AgriSync users you've dealt with ----

  /** Users you may look up and add: anyone you've dealt with or saved (never admins). */
  private async knownUser(owner: User, userId: string) {
    const [deals, saved] = await Promise.all([
      this.deals(owner.id),
      this.prisma.traderContact.findFirst({ where: { ownerId: owner.id, traderId: userId }, select: { id: true } }),
    ]);
    const user =
      deals.has(userId) || saved
        ? await this.prisma.user.findFirst({
            where: { id: userId, role: { not: "ADMIN" } },
            select: { id: true, firstName: true, lastName: true, email: true, phone: true, role: true, createdAt: true, claimedAt: true },
          })
        : null;
    if (!user) throw new NotFoundException("Trader not found.");
    return { user, contactId: saved?.id ?? null };
  }

  async details(owner: User, userId: string): Promise<TraderDetailsDto> {
    const { user, contactId } = await this.knownUser(owner, userId);
    const between = (a: string, b: string) => ({ OR: [{ sellerId: a, buyerId: b }, { sellerId: b, buyerId: a, imported: false }] });
    const [byStatus, delivered] = await Promise.all([
      this.prisma.supplyRequest.groupBy({ by: ["status"], where: between(owner.id, userId), _count: { _all: true } }),
      this.prisma.sellerOrder.count({
        where: {
          status: "DELIVERED",
          OR: [
            { sellerId: owner.id, request: { buyerId: userId } },
            { sellerId: userId, imported: false, request: { buyerId: owner.id } },
          ],
        },
      }),
    ]);
    const count = (s: string) => byStatus.find((g) => g.status === s)?._count._all ?? 0;
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      role: user.role === "ADMIN" ? null : user.role,
      memberSince: memberSince(user),
      requests: {
        total: byStatus.reduce((n, g) => n + g._count._all, 0),
        pending: count("PENDING"),
        accepted: count("ACCEPTED"),
        rejected: count("REJECTED"),
        delivered,
      },
      contactId,
    };
  }

  /** Saves an AgriSync user you've dealt with to your traders, and links your past supplies from them to it. */
  async addUser(owner: User, userId: string): Promise<TraderDto> {
    const { user, contactId } = await this.knownUser(owner, userId);
    if (contactId) throw new ConflictException("This trader is already in your list.");
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const created = await tx.traderContact.create({
          data: { ownerId: owner.id, traderId: userId, name: `${user.firstName} ${user.lastName}`.trim(), email: user.email, phone: user.phone },
        });
        await tx.supply.updateMany({
          where: { userId: owner.id, supplierId: null, request: { sellerId: userId } },
          data: { supplierId: created.id },
        });
        return created;
      });
      return this.one(owner, row.id);
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException("This trader is already in your list.");
      throw e;
    }
  }

  // ---- CSV import ----

  private async checkImport(owner: User, csv: string) {
    const { rows, warnings } = readImportCsv(csv, TRADER_COLUMNS, TRADER_REQUIRED);
    const emails = rows.map((r) => r.values.email ?? "");
    const [known, saved] = await Promise.all([
      lookupTraders(this.prisma, emails),
      this.prisma.traderContact.findMany({ where: { ownerId: owner.id }, select: { email: true, traderId: true } }),
    ]);
    const savedEmails = new Set(saved.flatMap((c) => (c.email ? [c.email.toLowerCase()] : [])));
    const savedUsers = new Set(saved.flatMap((c) => (c.traderId ? [c.traderId] : [])));
    return { checked: checkTraderRows(rows, owner, known, savedEmails, savedUsers), warnings };
  }

  async previewImport(owner: User, csv: string): Promise<ImportPreviewDto> {
    const { checked, warnings } = await this.checkImport(owner, csv);
    return toPreview(TRADER_COLUMNS, checked, warnings);
  }

  async importCsv(owner: User, csv: string): Promise<ImportResultDto> {
    const { checked } = await this.checkImport(owner, csv);
    const ok = checked.flatMap((c) => (c.ok ? [c.value] : []));
    await this.prisma.$transaction(async (tx) => {
      for (const t of ok) {
        const [firstName, ...rest] = t.name.split(/\s+/);
        const user = await tx.user.upsert({
          where: { email: t.email },
          update: {},
          create: { email: t.email, firstName, lastName: rest.join(" "), phone: t.phone, createdById: owner.id },
          select: { id: true },
        });
        await tx.traderContact.create({ data: { ownerId: owner.id, traderId: user.id, ...t } });
      }
    });
    return { imported: ok.length, skipped: checked.length - ok.length };
  }
}
