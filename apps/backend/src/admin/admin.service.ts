import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { toUserDto, USER_DTO_SELECT } from "../auth/auth.service.js";
import type { UserDto } from "../auth/dto/auth.dto.js";
import { hashPassword } from "../auth/password.js";
import { Prisma, type User } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { UpdateUserDto } from "./dto/update-user.dto.js";

/** User management for the admin portal. Guards against an admin locking themselves (or everyone) out. */
@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async listUsers(): Promise<UserDto[]> {
    const users = await this.prisma.user.findMany({ where: { role: { not: null } }, orderBy: { createdAt: "desc" }, select: USER_DTO_SELECT });
    return users.map(toUserDto);
  }

  async updateUser(actor: User, id: string, dto: UpdateUserDto): Promise<UserDto> {
    const target = await this.findOrThrow(id);

    const losesAdmin = target.role === "ADMIN" && dto.role !== undefined && dto.role !== "ADMIN";
    if (losesAdmin) {
      if (target.id === actor.id) throw new BadRequestException("You can't remove your own admin role.");
      await this.assertAnotherAdminExists(target.id);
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
    if (target.role === "ADMIN") await this.assertAnotherAdminExists(target.id);
    await this.prisma.user.delete({ where: { id } }); // sessions are removed by ON DELETE CASCADE
  }

  private async findOrThrow(id: string): Promise<User> {
    // Placeholders (traders recorded by users, not accounts) aren't managed here.
    const user = await this.prisma.user.findFirst({ where: { id, role: { not: null } } });
    if (!user) throw new NotFoundException("User not found.");
    return user;
  }

  /** The system must always keep at least one admin. */
  private async assertAnotherAdminExists(exceptId: string) {
    const others = await this.prisma.user.count({ where: { role: "ADMIN", id: { not: exceptId } } });
    if (!others) throw new BadRequestException("The system must keep at least one admin.");
  }
}
