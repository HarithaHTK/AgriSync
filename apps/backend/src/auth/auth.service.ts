import { ConflictException, Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash, randomBytes } from "node:crypto";
import type { AppConfig } from "../config/configuration.js";
import type { User } from "../generated/prisma/client.js";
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

export function toUserDto(u: Pick<User, keyof typeof USER_DTO_SELECT>): UserDto {
  const { id, email, firstName, lastName, role, createdAt } = u;
  return { id, email, firstName, lastName, role, createdAt: createdAt.toISOString() };
}

/** Admins land in the admin portal, sellers in the seller portal, suppliers in the supplier portal, buyers in the dashboard. */
const HOMES: Record<User["role"], string> = {
  ADMIN: "/admin",
  SELLER: "/seller",
  SUPPLIER: "/supplier",
  BUYER: "/dashboard",
};
export const homeFor = (role: User["role"]) => HOMES[role];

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

  /** Self-registration creates a BUYER, SELLER or SUPPLIER (per OPEN_ACCOUNT_TYPES); admins are only created by the startup seed. */
  async register(dto: RegisterDto): Promise<IssuedSession> {
    try {
      const passwordHash = await hashPassword(dto.password);
      const user = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email: dto.email,
            firstName: dto.firstName,
            lastName: dto.lastName,
            passwordHash,
            role: dto.accountType,
          },
        });
        // A seller signing up from a buyer's invite link becomes that buyer's linked supplier.
        if (dto.inviteToken && dto.accountType === "SELLER") {
          await tx.supplier.updateMany({
            where: { inviteToken: dto.inviteToken, sellerId: null },
            data: { sellerId: created.id, inviteToken: null },
          });
        }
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
    if (!user || !ok) throw new UnauthorizedException("Invalid email or password.");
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
    if (!session) return null;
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
