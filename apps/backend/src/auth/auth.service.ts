import { ConflictException, Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash, randomBytes } from "node:crypto";
import type { AppConfig } from "../config/configuration.js";
import type { Role, User } from "../generated/prisma/client.js";
import { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { AuthResponseDto, LoginDto, RegisterDto, UserDto } from "./dto/auth.dto.js";
import { DUMMY_HASH, hashPassword, verifyPassword } from "./password.js";

export const SESSION_COOKIE = "agrisync_session";

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export const USER_DTO_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  createdAt: true,
} as const;

/** For accounts only: placeholders (role null) never sign in and are left out of the admin list. */
export function toUserDto(u: Pick<User, keyof typeof USER_DTO_SELECT>): UserDto {
  const { id, email, firstName, lastName, role, createdAt } = u;
  return { id, email, firstName, lastName, role: role!, createdAt: createdAt.toISOString() };
}

/** Admins land in the admin portal, sellers in the seller portal, suppliers in the supplier portal, buyers in the dashboard. */
const HOMES: Record<Role, string> = {
  ADMIN: "/admin",
  SELLER: "/seller",
  SUPPLIER: "/supplier",
  BUYER: "/dashboard",
};
export const homeFor = (role: Role | null) => (role ? HOMES[role] : "/login");

export interface IssuedSession {
  token: string;
  expiresAt: Date;
  response: AuthResponseDto;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  /**
   * Self-registration creates a BUYER, SELLER or SUPPLIER (per OPEN_ACCOUNT_TYPES); admins are only created by the
   * startup seed. If someone already recorded this email as a trader (a placeholder: no role, no password), signing up
   * claims that row, keeping its id, so the traders lists and records that point at it now point at the new account.
   */
  async register(dto: RegisterDto): Promise<IssuedSession> {
    try {
      const passwordHash = await hashPassword(dto.password);
      const user = await this.prisma.$transaction(async (tx) => {
        const fields = { firstName: dto.firstName, lastName: dto.lastName, passwordHash, role: dto.accountType };
        const existing = await tx.user.findUnique({ where: { email: dto.email }, select: { id: true, role: true } });
        if (existing && existing.role) throw new ConflictException("An account with this email already exists.");
        const created = existing
          ? await tx.user.update({ where: { id: existing.id }, data: { ...fields, claimedAt: new Date() } })
          : await tx.user.create({ data: { email: dto.email, ...fields } });
        // Signing up from an invite link links the inviter's traders entry to the new account (unless they already
        // have one for it, e.g. it was linked by email above).
        if (dto.inviteToken) {
          const contact = await tx.traderContact.findUnique({ where: { inviteToken: dto.inviteToken } });
          if (contact && (!contact.traderId || contact.traderId === created.id)) {
            const dup = await tx.traderContact.findFirst({
              where: { ownerId: contact.ownerId, traderId: created.id, id: { not: contact.id } },
              select: { id: true },
            });
            await tx.traderContact.update({
              where: { id: contact.id },
              data: { inviteToken: null, ...(dup ? {} : { traderId: created.id }) },
            });
          }
        }
        // A claimed placeholder's other open invite links are spent too.
        await tx.traderContact.updateMany({ where: { traderId: created.id, inviteToken: { not: null } }, data: { inviteToken: null } });
        return created;
      });
      return this.issueSession(user);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        throw new ConflictException("An account with this email already exists.");
      }
      throw e;
    }
  }

  async login(dto: LoginDto): Promise<IssuedSession> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    const ok = await verifyPassword(dto.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok || !user.passwordHash || !user.role) throw new UnauthorizedException("Invalid email or password.");
    return this.issueSession(user);
  }

  async logout(token: string | undefined): Promise<void> {
    if (token) await this.prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }

  /** Returns the user for a valid, unexpired session token, or null. */
  async userForToken(token: string | undefined): Promise<User | null> {
    if (!token) return null;
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true },
    });
    if (!session || !session.user.role) return null;
    if (session.expiresAt <= new Date()) {
      await this.prisma.session.delete({ where: { id: session.id } }).catch(() => {});
      return null;
    }
    return session.user;
  }

  private async issueSession(user: User): Promise<IssuedSession> {
    const token = randomBytes(32).toString("base64url");
    const ttlMs = this.config.get("auth.sessionTtlHours", { infer: true }) * 3600_000;
    const expiresAt = new Date(Date.now() + ttlMs);
    await this.prisma.$transaction([
      // Opportunistic cleanup of this user's expired sessions.
      this.prisma.session.deleteMany({ where: { userId: user.id, expiresAt: { lte: new Date() } } }),
      this.prisma.session.create({ data: { tokenHash: hashToken(token), userId: user.id, expiresAt } }),
    ]);
    return { token, expiresAt, response: { user: toUserDto(user), redirectTo: homeFor(user.role) } };
  }
}
