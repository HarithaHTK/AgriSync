import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { lockRow } from "../common/lock.js";
import type { Prisma, Role, User, UserLocation } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type {
  CreateLocationDto,
  LocationDto,
  MarketLocationDto,
  MarketSide,
  TraderLocationDto,
  UpdateLocationDto,
} from "./dto/location.dto.js";
import { resolveRegion } from "./regions.js";

const toDto = (l: UserLocation): LocationDto => ({
  id: l.id,
  name: l.name,
  address: l.address,
  addressLine1: l.addressLine1,
  addressLine2: l.addressLine2,
  city: l.city,
  district: l.district,
  province: l.province,
  country: l.country,
  latitude: l.latitude,
  longitude: l.longitude,
  placeId: l.placeId,
  isDefault: l.isDefault,
  createdAt: l.createdAt.toISOString(),
  updatedAt: l.updatedAt.toISOString(),
});

/** Suppliers sell, so the market sees them as sellers. */
export const sideOf = (role: Role): MarketSide => (role === "BUYER" ? "BUYER" : "SELLER");

/** About 1 km: close enough to show the region, too coarse to point at someone's farm or home. */
const coarse = (n: number) => Math.round(n * 100) / 100;

const PUBLIC_FIELDS = { city: true, district: true, province: true, latitude: true, longitude: true } as const;

const toMarket = (
  side: MarketSide,
  l: Pick<UserLocation, "city" | "district" | "province" | "latitude" | "longitude">,
): MarketLocationDto => ({
  side,
  city: l.city,
  district: l.district,
  province: l.province,
  latitude: coarse(l.latitude),
  longitude: coarse(l.longitude),
});

/**
 * A user's saved places. Rule: once a user has any location, exactly one is the default. Writes lock the user's row so
 * two concurrent requests can't both leave a default (or none).
 */
@Injectable()
export class LocationsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: User): Promise<LocationDto[]> {
    const rows = await this.prisma.userLocation.findMany({
      where: { userId: user.id },
      orderBy: [{ isDefault: "desc" }, { name: "asc" }, { createdAt: "asc" }],
    });
    return rows.map(toDto);
  }

  /** Saved locations of the caller's traders who are AgriSync users, without their addresses. */
  async listTraderLocations(user: User): Promise<TraderLocationDto[]> {
    const traders = await this.prisma.trader.findMany({
      where: { ownerId: user.id, userId: { not: null } },
      orderBy: { name: "asc" },
      select: { id: true, name: true, user: { select: { role: true, locations: { select: PUBLIC_FIELDS } } } },
    });
    return traders.flatMap((t) =>
      t.user ? t.user.locations.map((l) => ({ traderId: t.id, traderName: t.name, ...toMarket(sideOf(t.user!.role), l) })) : [],
    );
  }

  /** Every other buyer's, seller's and supplier's saved locations: only the side and a rounded position. */
  async listMarketLocations(user: User): Promise<MarketLocationDto[]> {
    const rows = await this.prisma.userLocation.findMany({
      where: { userId: { not: user.id }, user: { role: { not: "ADMIN" } } },
      orderBy: [{ district: "asc" }, { city: "asc" }],
      select: { ...PUBLIC_FIELDS, user: { select: { role: true } } },
    });
    return rows.map((l) => toMarket(sideOf(l.user.role), l));
  }

  async create(user: User, dto: CreateLocationDto): Promise<LocationDto> {
    return this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "users", user.id);
      const isDefault = dto.isDefault === true || (await tx.userLocation.count({ where: { userId: user.id } })) === 0;
      if (isDefault) await this.clearDefault(tx, user.id);
      const region = this.region(dto);
      const created = await tx.userLocation.create({
        data: { ...dto, ...region, placeId: dto.placeId ?? null, isDefault, userId: user.id },
      });
      return toDto(created);
    });
  }

  async update(user: User, id: string, dto: UpdateLocationDto): Promise<LocationDto> {
    return this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "users", user.id);
      const existing = await this.findOwned(tx, user, id);
      // The default can only move by making another location the default, so there is always one.
      const isDefault = existing.isDefault || dto.isDefault === true;
      if (isDefault && !existing.isDefault) await this.clearDefault(tx, user.id);
      // Check the region against what the location will be after the change (old values fill what wasn't sent).
      const touchesRegion = dto.city !== undefined || dto.district !== undefined || dto.province !== undefined;
      const region = touchesRegion
        ? this.region({
            city: dto.city ?? existing.city ?? "",
            district: dto.district ?? existing.district ?? "",
            province: dto.province ?? existing.province ?? "",
          })
        : {};
      const updated = await tx.userLocation.update({ where: { id }, data: { ...dto, ...region, isDefault } });
      return toDto(updated);
    });
  }

  async remove(user: User, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "users", user.id);
      const existing = await this.findOwned(tx, user, id);
      await tx.userLocation.delete({ where: { id } });
      if (existing.isDefault) {
        const next = await tx.userLocation.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "asc" } });
        if (next) await tx.userLocation.update({ where: { id: next.id }, data: { isDefault: true } });
      }
    });
  }

  /** Validates city ∈ district ∈ province and returns the canonical names to store. */
  private region(input: { city: string; district: string; province: string }) {
    const r = resolveRegion(input);
    if (typeof r === "string") throw new BadRequestException(r);
    return { city: r.city.name, district: r.district.name, province: r.province.name };
  }

  private clearDefault(tx: Prisma.TransactionClient, userId: string) {
    return tx.userLocation.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
  }

  private async findOwned(tx: Prisma.TransactionClient, user: User, id: string): Promise<UserLocation> {
    const l = await tx.userLocation.findFirst({ where: { id, userId: user.id } });
    if (!l) throw new NotFoundException("Location not found.");
    return l;
  }
}
