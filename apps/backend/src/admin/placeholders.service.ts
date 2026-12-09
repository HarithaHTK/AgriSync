import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import type { AdminPlaceholderDto } from "./dto/admin-placeholder.dto.js";

/** Placeholder traders as admins see them, with who added them, how many users have them, and any pending invite. */
@Injectable()
export class PlaceholdersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Most-added first, then newest. */
  async list(): Promise<AdminPlaceholderDto[]> {
    const now = new Date();
    const rows = await this.prisma.placeholderTrader.findMany({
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
