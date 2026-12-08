import { Injectable, NotFoundException } from "@nestjs/common";
import { toIso } from "../consumption/consumption.rollup.js";
import type { Notification, User } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { NotificationDto, NotificationPageDto, NotificationSettingsDto, UpdateNotificationSettingDto } from "./dto/notification.dto.js";
import {
  categoryOf,
  KEPT_DAYS,
  NOTIFICATION_CATEGORIES,
  type NotificationTargetName,
  type NotificationTypeName,
} from "./notification-types.js";
import { writeReminders } from "./reminders.js";

const PAGE = 30;

const toDto = (n: Notification): NotificationDto => ({
  id: n.id,
  type: n.type as NotificationTypeName,
  category: categoryOf(n.type as NotificationTypeName),
  target: n.target as NotificationTargetName | null,
  targetId: n.targetId,
  actorName: n.actorName,
  product: n.product,
  quantity: n.quantity?.toNumber() ?? null,
  unit: n.unit,
  date: n.date ? toIso(n.date) : null,
  note: n.note,
  read: n.readAt !== null,
  createdAt: n.createdAt.toISOString(),
});

/** A user's own notifications and which categories they want. Others write them with notify(). */
@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: User, before?: string): Promise<NotificationPageDto> {
    // Only for the first page: a later one carries on from what was already shown.
    if (!before) await this.refresh(user);
    const rows = await this.prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PAGE + 1,
      ...(before ? { cursor: { id: before }, skip: 1 } : {}),
    });
    return { items: rows.slice(0, PAGE).map(toDto), nextBefore: rows.length > PAGE ? rows[PAGE - 1].id : null };
  }

  async unreadCount(user: User): Promise<{ unread: number }> {
    await this.refresh(user);
    return { unread: await this.prisma.notification.count({ where: { userId: user.id, readAt: null } }) };
  }

  async markRead(user: User, id: string): Promise<NotificationDto> {
    await this.prisma.notification.updateMany({ where: { id, userId: user.id, readAt: null }, data: { readAt: new Date() } });
    const row = await this.prisma.notification.findFirst({ where: { id, userId: user.id } });
    if (!row) throw new NotFoundException("Notification not found.");
    return toDto(row);
  }

  async markAllRead(user: User): Promise<{ unread: number }> {
    await this.prisma.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
    return { unread: 0 };
  }

  async settings(user: User): Promise<NotificationSettingsDto> {
    const { notificationsOff } = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { notificationsOff: true },
    });
    return { categories: NOTIFICATION_CATEGORIES.map((category) => ({ category, enabled: !notificationsOff.includes(category) })) };
  }

  async updateSetting(user: User, { category, enabled }: UpdateNotificationSettingDto): Promise<NotificationSettingsDto> {
    // One statement, so two switches flipped at once can't undo each other.
    await this.prisma.$executeRaw`
      UPDATE "users" SET "notifications_off" = CASE
        WHEN ${enabled} THEN array_remove("notifications_off", ${category})
        ELSE array_append(array_remove("notifications_off", ${category}), ${category})
      END
      WHERE "id" = ${user.id}::uuid`;
    return this.settings(user);
  }

  private async refresh(user: User): Promise<void> {
    const oldest = new Date(Date.now() - KEPT_DAYS * 86_400_000);
    await this.prisma.notification.deleteMany({ where: { userId: user.id, createdAt: { lt: oldest } } });
    await writeReminders(this.prisma, user);
  }
}
