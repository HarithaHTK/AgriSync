import { Injectable, NotFoundException } from "@nestjs/common";
import { lockRow } from "../common/lock.js";
import type { Prisma, User, UserLocation } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { CreateLocationDto, LocationDto, UpdateLocationDto } from "./dto/location.dto.js";

const toDto = (l: UserLocation): LocationDto => ({
  id: l.id,
  name: l.name,
  address: l.address,
  latitude: l.latitude,
  longitude: l.longitude,
  placeId: l.placeId,
  isDefault: l.isDefault,
  createdAt: l.createdAt.toISOString(),
  updatedAt: l.updatedAt.toISOString(),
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

  async create(user: User, dto: CreateLocationDto): Promise<LocationDto> {
    return this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "users", user.id);
      const isDefault = dto.isDefault === true || (await tx.userLocation.count({ where: { userId: user.id } })) === 0;
      if (isDefault) await this.clearDefault(tx, user.id);
      const created = await tx.userLocation.create({
        data: { ...dto, placeId: dto.placeId ?? null, isDefault, userId: user.id },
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
      const updated = await tx.userLocation.update({ where: { id }, data: { ...dto, isDefault } });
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

  private clearDefault(tx: Prisma.TransactionClient, userId: string) {
    return tx.userLocation.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
  }

  private async findOwned(tx: Prisma.TransactionClient, user: User, id: string): Promise<UserLocation> {
    const l = await tx.userLocation.findFirst({ where: { id, userId: user.id } });
    if (!l) throw new NotFoundException("Location not found.");
    return l;
  }
}
