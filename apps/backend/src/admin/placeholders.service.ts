import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { AdminPlaceholderDto, UpdatePlaceholderDto } from "./dto/admin-placeholder.dto.js";
import type { BulkResultDto } from "./dto/bulk.dto.js";

/** Placeholder traders as admins see them, with who added them, how many users have them, and any pending invite. */
@Injectable()
export class PlaceholdersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Most-added first, then newest. */
  async list(): Promise<AdminPlaceholderDto[]> {
    return this.query();
  }

  private async one(id: string): Promise<AdminPlaceholderDto> {
    const [row] = await this.query(id);
    if (!row) throw new NotFoundException("Placeholder not found. They may have just joined AgriSync.");
    return row;
  }

  /**
   * Fixes a placeholder's details. A new email must be nobody's yet; the traders linked to it get the new email too.
   * Users' own trader names, phones and notes stay as they wrote them.
   */
  async update(id: string, dto: UpdatePlaceholderDto): Promise<AdminPlaceholderDto> {
    const existing = await this.prisma.placeholderTrader.findUnique({ where: { id }, select: { email: true } });
    if (!existing) throw new NotFoundException("Placeholder not found. They may have just joined AgriSync.");
    const emailChanged = dto.email !== undefined && dto.email !== existing.email;
    if (emailChanged) {
      const user = await this.prisma.user.findFirst({ where: { email: { equals: dto.email, mode: "insensitive" } }, select: { id: true } });
      if (user) throw new ConflictException("That email belongs to an AgriSync account. Users can add that account as a trader instead.");
    }
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.placeholderTrader.update({ where: { id }, data: dto });
        if (emailChanged) await tx.trader.updateMany({ where: { placeholderId: id }, data: { email: dto.email } });
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        throw new ConflictException("Another placeholder already has that email.");
      }
      throw e;
    }
    return this.one(id);
  }

  /**
   * Deletes a placeholder. Users who had them as a trader keep that trader (and its deals) as their own private record,
   * no longer shared or linked when someone signs up with the email.
   */
  async remove(id: string): Promise<void> {
    const { count } = await this.prisma.placeholderTrader.deleteMany({ where: { id } });
    if (!count) throw new NotFoundException("Placeholder not found. They may have just joined AgriSync.");
  }

  /** Deletes several placeholders; ones already gone (e.g. they just joined) are reported, not an error. */
  async bulkRemove(ids: string[]): Promise<BulkResultDto> {
    const unique = [...new Set(ids)];
    const found = await this.prisma.placeholderTrader.findMany({ where: { id: { in: unique } }, select: { id: true } });
    const existing = new Set(found.map((p) => p.id));
    await this.prisma.placeholderTrader.deleteMany({ where: { id: { in: [...existing] } } });
    return {
      done: unique.filter((id) => existing.has(id)),
      failed: unique.filter((id) => !existing.has(id)).map((id) => ({ id, name: id, reason: "Not found. They may have just joined AgriSync." })),
    };
  }

  private async query(id?: string): Promise<AdminPlaceholderDto[]> {
    const now = new Date();
    const rows = await this.prisma.placeholderTrader.findMany({
      where: id ? { id } : undefined,
      include: {
        createdBy: { select: { id: true, firstName: true, lastName: true, email: true } },
        _count: { select: { traders: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    const invites = rows.length
      ? await this.prisma.userInvite.findMany({
          where: { email: { in: rows.map((r) => r.email) }, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
          select: { id: true, email: true, role: true, expiresAt: true },
        })
      : [];
    const inviteByEmail = new Map(invites.map((i) => [i.email.toLowerCase(), i]));
    return rows
      .map((r) => {
        const invite = inviteByEmail.get(r.email);
        return {
          id: r.id,
          name: r.name,
          email: r.email,
          phone: r.phone,
          location: r.location,
          addedBy: r.createdBy ? { id: r.createdBy.id, name: `${r.createdBy.firstName} ${r.createdBy.lastName}`, email: r.createdBy.email } : null,
          traderCount: r._count.traders,
          invite: invite ? { id: invite.id, role: invite.role, expiresAt: invite.expiresAt.toISOString() } : null,
          createdAt: r.createdAt.toISOString(),
        };
      })
      .sort((a, b) => b.traderCount - a.traderCount);
  }
}
