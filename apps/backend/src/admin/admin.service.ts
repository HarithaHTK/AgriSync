import { BadRequestException, ConflictException, HttpException, Injectable, NotFoundException } from "@nestjs/common";
import { toUserDto, USER_DTO_SELECT } from "../auth/auth.service.js";
import type { UserDto } from "../auth/dto/auth.dto.js";
import type { AdminUserDto, SuspendUserDto } from "./dto/admin-user.dto.js";
import type { BulkResultDto } from "./dto/bulk.dto.js";
import { hashPassword } from "../auth/password.js";
import { Prisma, type User } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { UpdateUserDto } from "./dto/update-user.dto.js";

const ADMIN_USER_SELECT = { ...USER_DTO_SELECT, suspendedAt: true, suspendedReason: true, lastLoginAt: true } as const;

function toAdminUserDto(u: Pick<User, keyof typeof ADMIN_USER_SELECT>): AdminUserDto {
  return {
    ...toUserDto(u),
    suspendedAt: u.suspendedAt?.toISOString() ?? null,
    suspendedReason: u.suspendedReason,
    lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
  };
}

/** User management for the admin portal. Guards against an admin locking themselves (or everyone) out. */
@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async listUsers(): Promise<AdminUserDto[]> {
    const users = await this.prisma.user.findMany({ orderBy: { createdAt: "desc" }, select: ADMIN_USER_SELECT });
    return users.map(toAdminUserDto);
  }

  /** Blocks the account: ends its sessions and revokes its MCP tokens. Its data stays; reactivate() undoes it. */
  async suspendUser(actor: User, id: string, dto: SuspendUserDto): Promise<AdminUserDto> {
    const target = await this.findOrThrow(id);
    if (target.id === actor.id) throw new BadRequestException("You can't suspend your own account.");
    if (target.role === "ADMIN" && !target.suspendedAt) await this.assertAnotherAdminExists(target.id);
    const now = new Date();
    const [updated] = await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id },
        // Suspending again only updates the reason; the original date stays.
        data: { suspendedAt: target.suspendedAt ?? now, suspendedReason: dto.reason || null },
        select: ADMIN_USER_SELECT,
      }),
      this.prisma.session.deleteMany({ where: { userId: id } }),
      this.prisma.mcpToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: now } }),
    ]);
    return toAdminUserDto(updated);
  }

  /** Lets a suspended user sign in again. Revoked MCP tokens stay revoked; they connect their AI tools again. */
  async reactivateUser(id: string): Promise<AdminUserDto> {
    await this.findOrThrow(id);
    const updated = await this.prisma.user.update({
      where: { id },
      data: { suspendedAt: null, suspendedReason: null },
      select: ADMIN_USER_SELECT,
    });
    return toAdminUserDto(updated);
  }

  async updateUser(actor: User, id: string, dto: UpdateUserDto): Promise<UserDto> {
    const target = await this.findOrThrow(id);

    const losesAdmin = target.role === "ADMIN" && dto.role !== undefined && dto.role !== "ADMIN";
    if (losesAdmin) {
      if (target.id === actor.id) throw new BadRequestException("You can't remove your own admin role.");
      if (!target.suspendedAt) await this.assertAnotherAdminExists(target.id);
    }

    const { password, ...fields } = dto;
    try {
      const [updated] = await this.prisma.$transaction([
        this.prisma.user.update({
          where: { id },
          data: { ...fields, ...(password ? { passwordHash: await hashPassword(password) } : {}) },
          select: USER_DTO_SELECT,
        }),
        // A password reset signs the user out everywhere (except the admin's own current session if editing self).
        ...(password && target.id !== actor.id ? [this.prisma.session.deleteMany({ where: { userId: id } })] : []),
      ]);
      return toUserDto(updated);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        throw new ConflictException("Another account already uses this email.");
      }
      throw e;
    }
  }

  async deleteUser(actor: User, id: string): Promise<void> {
    const target = await this.findOrThrow(id);
    if (target.id === actor.id) throw new BadRequestException("You can't delete your own account.");
    if (target.role === "ADMIN" && !target.suspendedAt) await this.assertAnotherAdminExists(target.id);
    await this.prisma.user.delete({ where: { id } }); // sessions are removed by ON DELETE CASCADE
  }

  // ---- Bulk actions: each user is handled on its own, with the same rules as one at a time ----

  /**
   * Runs `action` for each id in order, so the safety rules see the earlier changes (e.g. suspending every active
   * admin stops before the last one). Rule failures are reported per user; anything else is thrown.
   */
  private async bulk(ids: string[], action: (id: string) => Promise<unknown>): Promise<BulkResultDto> {
    const unique = [...new Set(ids)];
    const names = new Map(
      (await this.prisma.user.findMany({ where: { id: { in: unique } }, select: { id: true, firstName: true, lastName: true } })).map((u) => [
        u.id,
        `${u.firstName} ${u.lastName}`,
      ]),
    );
    const result: BulkResultDto = { done: [], failed: [] };
    for (const id of unique) {
      try {
        await action(id);
        result.done.push(id);
      } catch (e) {
        if (!(e instanceof HttpException)) throw e;
        result.failed.push({ id, name: names.get(id) ?? id, reason: e.message });
      }
    }
    return result;
  }

  bulkSuspend(actor: User, ids: string[], reason?: string): Promise<BulkResultDto> {
    return this.bulk(ids, (id) => this.suspendUser(actor, id, { reason }));
  }

  bulkReactivate(ids: string[]): Promise<BulkResultDto> {
    return this.bulk(ids, (id) => this.reactivateUser(id));
  }

  bulkDelete(actor: User, ids: string[]): Promise<BulkResultDto> {
    return this.bulk(ids, (id) => this.deleteUser(actor, id));
  }

  private async findOrThrow(id: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException("User not found.");
    return user;
  }

  /** The system must always keep at least one admin who can sign in (suspended admins don't count). */
  private async assertAnotherAdminExists(exceptId: string) {
    const others = await this.prisma.user.count({ where: { role: "ADMIN", suspendedAt: null, id: { not: exceptId } } });
    if (!others) throw new BadRequestException("The system must keep at least one active admin.");
  }
}
