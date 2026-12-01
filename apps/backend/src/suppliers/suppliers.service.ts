import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { randomBytes } from "node:crypto";
import type { AppConfig } from "../config/configuration.js";
import { toIso } from "../consumption/consumption.rollup.js";
import { Prisma, type User } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type {
  CreateSupplierDto,
  InvitePreviewDto,
  SellerDetailsDto,
  SupplierDto,
  SupplierInviteDto,
  UpdateSupplierDto,
} from "./dto/supplier.dto.js";

const SUPPLIER_INCLUDE = {
  seller: { select: { id: true, firstName: true, lastName: true } },
  _count: { select: { supplies: true } },
} as const satisfies Prisma.SupplierInclude;
type SupplierRow = Prisma.SupplierGetPayload<{ include: typeof SUPPLIER_INCLUDE }>;

const toDto = (s: SupplierRow, lastSupply: Date | null = null): SupplierDto => ({
  id: s.id,
  name: s.name,
  phone: s.phone,
  email: s.email,
  location: s.location,
  products: s.products,
  notes: s.notes,
  seller: s.seller,
  invited: !!s.inviteToken,
  invitedAt: s.invitedAt?.toISOString() ?? null,
  supplyCount: s._count.supplies,
  lastSupplyDate: lastSupply ? toIso(lastSupply) : null,
  createdAt: s.createdAt.toISOString(),
});

const isUniqueViolation = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

/**
 * Each buyer's list of suppliers: people they get supplies from, optionally linked to an AgriSync seller (added
 * from a seller's request, or joined through the buyer's invite link). Every query is scoped to the buyer.
 */
@Injectable()
export class SuppliersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  async list(buyer: User): Promise<SupplierDto[]> {
    const [rows, latest] = await Promise.all([
      this.prisma.supplier.findMany({ where: { buyerId: buyer.id }, orderBy: { name: "asc" }, include: SUPPLIER_INCLUDE }),
      this.prisma.supply.groupBy({
        by: ["supplierId"],
        where: { userId: buyer.id, supplierId: { not: null }, status: { not: "CANCELLED" } },
        _max: { date: true },
      }),
    ]);
    const last = new Map(latest.map((g) => [g.supplierId, g._max.date]));
    return rows.map((r) => toDto(r, last.get(r.id) ?? null));
  }

  private async one(buyer: User, id: string): Promise<SupplierDto> {
    const row = await this.prisma.supplier.findFirst({ where: { id, buyerId: buyer.id }, include: SUPPLIER_INCLUDE });
    if (!row) throw new NotFoundException("Supplier not found.");
    const latest = await this.prisma.supply.aggregate({
      where: { supplierId: id, status: { not: "CANCELLED" } },
      _max: { date: true },
    });
    return toDto(row, latest._max.date);
  }

  async create(buyer: User, dto: CreateSupplierDto): Promise<SupplierDto | SupplierInviteDto> {
    const { invite, ...fields } = dto;
    const row = await this.prisma.supplier.create({ data: { buyerId: buyer.id, ...fields } });
    return invite ? this.invite(buyer, row.id) : this.one(buyer, row.id);
  }

  async update(buyer: User, id: string, dto: UpdateSupplierDto): Promise<SupplierDto> {
    const { count } = await this.prisma.supplier.updateMany({ where: { id, buyerId: buyer.id }, data: dto });
    if (!count) throw new NotFoundException("Supplier not found.");
    return this.one(buyer, id);
  }

  /** Past supplies keep the supplier's name; they're just no longer linked to an entry. */
  async remove(buyer: User, id: string): Promise<void> {
    const { count } = await this.prisma.supplier.deleteMany({ where: { id, buyerId: buyer.id } });
    if (!count) throw new NotFoundException("Supplier not found.");
  }

  /** Returns the supplier's invite link, creating it the first time. */
  async invite(buyer: User, id: string): Promise<SupplierInviteDto> {
    const row = await this.prisma.supplier.findFirst({ where: { id, buyerId: buyer.id } });
    if (!row) throw new NotFoundException("Supplier not found.");
    if (row.sellerId) throw new BadRequestException("This supplier is already on AgriSync as a seller.");
    let token = row.inviteToken;
    if (!token) {
      token = randomBytes(24).toString("base64url");
      await this.prisma.supplier.update({ where: { id }, data: { inviteToken: token, invitedAt: new Date() } });
    }
    const url = new URL("/register", this.config.get("portalUrl", { infer: true }));
    url.searchParams.set("invite", token);
    return { token, url: url.toString(), supplier: await this.one(buyer, id) };
  }

  /** Public: what the sign-up page shows for an unused invite link. */
  async previewInvite(token: string): Promise<InvitePreviewDto> {
    const row = await this.prisma.supplier.findUnique({
      where: { inviteToken: token },
      include: { buyer: { select: { firstName: true, lastName: true } } },
    });
    if (!row || row.sellerId) throw new NotFoundException("This invite link isn't valid any more.");
    return { buyerName: `${row.buyer.firstName} ${row.buyer.lastName}`, name: row.name, email: row.email };
  }

  // ---- AgriSync sellers ----

  /** Sellers and suppliers a buyer may look up and add: those who've sent them at least one supply request. */
  private async knownSeller(buyer: User, sellerId: string) {
    const seller = await this.prisma.user.findFirst({
      where: { id: sellerId, role: { in: ["SELLER", "SUPPLIER"] }, sentRequests: { some: { buyerId: buyer.id } } },
      select: { id: true, firstName: true, lastName: true, email: true, createdAt: true },
    });
    if (!seller) throw new NotFoundException("Seller not found.");
    return seller;
  }

  async sellerDetails(buyer: User, sellerId: string): Promise<SellerDetailsDto> {
    const seller = await this.knownSeller(buyer, sellerId);
    const [byStatus, delivered, supplier] = await Promise.all([
      this.prisma.supplyRequest.groupBy({
        by: ["status"],
        where: { sellerId, buyerId: buyer.id },
        _count: { _all: true },
      }),
      this.prisma.sellerOrder.count({ where: { sellerId, status: "DELIVERED", request: { buyerId: buyer.id } } }),
      this.prisma.supplier.findFirst({ where: { buyerId: buyer.id, sellerId }, select: { id: true } }),
    ]);
    const count = (s: string) => byStatus.find((g) => g.status === s)?._count._all ?? 0;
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
      supplierId: supplier?.id ?? null,
    };
  }

  /** Adds a seller who's sent you requests to your suppliers, and links their past accepted supplies to it. */
  async addSeller(buyer: User, sellerId: string): Promise<SupplierDto> {
    const seller = await this.knownSeller(buyer, sellerId);
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const created = await tx.supplier.create({
          data: { buyerId: buyer.id, sellerId, name: `${seller.firstName} ${seller.lastName}`, email: seller.email },
        });
        await tx.supply.updateMany({
          where: { userId: buyer.id, supplierId: null, request: { sellerId } },
          data: { supplierId: created.id },
        });
        return created;
      });
      return this.one(buyer, row.id);
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException("This seller is already in your suppliers.");
      throw e;
    }
  }
}
