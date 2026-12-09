import { Injectable } from "@nestjs/common";
import { AiSettingsService } from "../ai-settings/ai-settings.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { AdminDashboardDto, DailyCountDto, OrderStatusCountsDto, RoleCountsDto } from "./dto/dashboard.dto.js";

const DAY_MS = 86_400_000;
const DAYS = 30;

const utcDay = (d: Date) => d.toISOString().slice(0, 10);

/** Counts for the admin dashboard: users, AI and marketplace activity. Everything is counted here, never in the portal. */
@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly aiSettings: AiSettingsService,
  ) {}

  async dashboard(): Promise<AdminDashboardDto> {
    const now = new Date();
    // The first of the 30 days, at UTC midnight, so every day in the chart is whole.
    const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - (DAYS - 1) * DAY_MS);
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    // A token still works if it isn't revoked and either it or (OAuth) its refresh token hasn't expired.
    const tokenWorks = {
      revokedAt: null,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }, { refreshExpiresAt: { gt: now } }],
    };

    const p = this.prisma;
    const [
      byRoleRows,
      suspended,
      recentUsers,
      pendingInvites,
      recentSignIns,
      savedChats,
      chatsLast30Days,
      activeMcpTokens,
      mcpUsers,
      briefsOffUsers,
      openDemands,
      openOffers,
      orderRows,
      effective,
      placeholders,
    ] = await Promise.all([
      p.user.groupBy({ by: ["role"], _count: { _all: true } }),
      p.user.count({ where: { suspendedAt: { not: null } } }),
      p.user.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true } }),
      p.userInvite.count({ where: { acceptedAt: null, revokedAt: null, expiresAt: { gt: now } } }),
      p.user.findMany({
        where: { lastLoginAt: { not: null } },
        orderBy: { lastLoginAt: "desc" },
        take: 5,
        select: { id: true, firstName: true, lastName: true, email: true, role: true, lastLoginAt: true },
      }),
      p.assistantChat.count(),
      p.assistantChat.count({ where: { createdAt: { gte: since } } }),
      p.mcpToken.count({ where: tokenWorks }),
      p.user.count({ where: { mcpTokens: { some: tokenWorks } } }),
      p.user.count({ where: { aiBriefs: false, role: { not: "ADMIN" } } }),
      p.feedPost.count({ where: { status: "OPEN" } }),
      p.produceOffer.count({ where: { status: "OPEN" } }),
      p.sellerOrder.groupBy({ by: ["status"], where: { createdAt: { gte: monthStart } }, _count: { _all: true } }),
      this.aiSettings.effective(),
      p.placeholderTrader.findMany({
        select: { id: true, name: true, email: true, createdAt: true, _count: { select: { traders: true } } },
      }),
    ]);
    const invitedEmails = new Set(
      placeholders.length
        ? (
            await p.userInvite.findMany({
              where: { email: { in: placeholders.map((x) => x.email) }, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
              select: { email: true },
            })
          ).map((i) => i.email.toLowerCase())
        : [],
    );

    const byRole: RoleCountsDto = { ADMIN: 0, BUYER: 0, SELLER: 0, SUPPLIER: 0 };
    for (const r of byRoleRows) byRole[r.role] = r._count._all;
    const total = Object.values(byRole).reduce((a, b) => a + b, 0);

    const perDay = new Map<string, number>();
    for (const u of recentUsers) perDay.set(utcDay(u.createdAt), (perDay.get(utcDay(u.createdAt)) ?? 0) + 1);
    const signupsByDay: DailyCountDto[] = Array.from({ length: DAYS }, (_, i) => {
      const date = utcDay(new Date(since.getTime() + i * DAY_MS));
      return { date, count: perDay.get(date) ?? 0 };
    });

    const ordersByStatus: OrderStatusCountsDto = { IN_PROGRESS: 0, READY: 0, DELIVERED: 0, CANCELLED: 0 };
    for (const r of orderRows) ordersByStatus[r.status] = r._count._all;

    return {
      users: {
        total,
        byRole,
        active: total - suspended,
        suspended,
        newLast30Days: recentUsers.length,
        pendingInvites,
        signupsByDay,
        recentSignIns: recentSignIns.map((u) => ({
          id: u.id,
          name: `${u.firstName} ${u.lastName}`,
          email: u.email,
          role: u.role,
          lastLoginAt: u.lastLoginAt!.toISOString(),
        })),
        placeholders: {
          total: placeholders.length,
          invited: placeholders.filter((x) => invitedEmails.has(x.email)).length,
          newLast30Days: placeholders.filter((x) => x.createdAt >= since).length,
          mostAdded: [...placeholders]
            .sort((a, b) => b._count.traders - a._count.traders || b.createdAt.getTime() - a.createdAt.getTime())
            .slice(0, 5)
            .map((x) => ({ id: x.id, name: x.name, email: x.email, traderCount: x._count.traders, invited: invitedEmails.has(x.email) })),
        },
      },
      ai: { effective, savedChats, chatsLast30Days, activeMcpTokens, mcpUsers, briefsOffUsers },
      marketplace: {
        openDemands,
        openOffers,
        ordersThisMonth: Object.values(ordersByStatus).reduce((a, b) => a + b, 0),
        ordersByStatus,
      },
      generatedAt: now.toISOString(),
    };
  }
}
