import { BadRequestException, ConflictException, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash, randomBytes } from "node:crypto";
import type { AppConfig } from "../config/configuration.js";
import type { User } from "../generated/prisma/client.js";
import { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { claimPlaceholder } from "../traders/placeholders.js";
import type {
  AuthResponseDto,
  ChangePasswordDto,
  ClientType,
  LoginDto,
  RegisterDto,
  UpdateProfileDto,
  UserDto,
} from "./dto/auth.dto.js";
import { DUMMY_HASH, hashPassword, verifyPassword } from "./password.js";

export const SESSION_COOKIE = "agrisync_session";

export const SUSPENDED_MESSAGE = "This account is suspended. Contact an administrator.";

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export const USER_DTO_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  aiBriefs: true,
  aiLanguage: true,
  createdAt: true,
} as const;

export function toUserDto(u: Pick<User, keyof typeof USER_DTO_SELECT>): UserDto {
  const { id, email, firstName, lastName, role, aiBriefs, aiLanguage, createdAt } = u;
  return { id, email, firstName, lastName, role, aiBriefs, aiLanguage, createdAt: createdAt.toISOString() };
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
  /** True when the token goes in the response body (mobile) instead of a cookie (portal). */
  inBody: boolean;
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
        // Traders others added for this email before they joined now point at the new account.
        await claimPlaceholder(tx, created);
        return created;
      });
      return this.issueSession(user, dto.client);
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
    // Checked only after the password, so it never tells a stranger which emails have accounts.
    if (user.suspendedAt) throw new ForbiddenException(SUSPENDED_MESSAGE);
    return this.issueSession(user, dto.client);
  }

  async logout(token: string | undefined): Promise<void> {
    if (token) await this.prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }

  /** Updates the signed-in user's own name and email. Role is never changed here. Changing the email needs the current password. */
  async updateProfile(user: User, dto: UpdateProfileDto): Promise<UserDto> {
    const emailChanged = dto.email !== undefined && dto.email !== user.email;
    if (emailChanged) await this.assertPassword(user, dto.currentPassword, "Enter your current password to change your email.");
    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const row = await tx.user.update({
          where: { id: user.id },
          data: { firstName: dto.firstName, lastName: dto.lastName, email: emailChanged ? dto.email : undefined, aiBriefs: dto.aiBriefs, aiLanguage: dto.aiLanguage },
          select: USER_DTO_SELECT,
        });
        // A placeholder trader with the new email is this user too.
        if (emailChanged) await claimPlaceholder(tx, { id: user.id, email: row.email });
        return row;
      });
      return toUserDto(updated);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        throw new ConflictException("An account with this email already exists.");
      }
      throw e;
    }
  }

  /** Changes the signed-in user's password and signs out their other sessions (this one stays signed in). */
  async changePassword(user: User, token: string | undefined, dto: ChangePasswordDto): Promise<void> {
    await this.assertPassword(user, dto.currentPassword, "Enter your current password.");
    const passwordHash = await hashPassword(dto.newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
      this.prisma.session.deleteMany({
        where: { userId: user.id, ...(token ? { tokenHash: { not: hashToken(token) } } : {}) },
      }),
    ]);
  }

  private async assertPassword(user: User, password: string | undefined, missing: string): Promise<void> {
    if (!password) throw new BadRequestException(missing);
    if (!(await verifyPassword(password, user.passwordHash))) {
      throw new BadRequestException("Current password is incorrect.");
    }
  }

  /**
   * Returns the user for a valid, unexpired session token, or null. With `renew` (bearer tokens), a session in the
   * second half of its mobile lifetime is extended to a full one.
   */
  async userForToken(token: string | undefined, renew = false): Promise<User | null> {
    if (!token) return null;
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true },
    });
    if (!session || session.user.suspendedAt) return null;
    if (session.expiresAt <= new Date()) {
      await this.prisma.session.delete({ where: { id: session.id } }).catch(() => {});
      return null;
    }
    if (renew) {
      const ttlMs = this.config.get("auth.mobileSessionTtlHours", { infer: true }) * 3600_000;
      if (session.expiresAt.getTime() - Date.now() < ttlMs / 2) {
        await this.prisma.session
          .update({ where: { id: session.id }, data: { expiresAt: new Date(Date.now() + ttlMs) } })
          .catch(() => {});
      }
    }
    return session.user;
  }

  async issueSession(user: User, client?: ClientType): Promise<IssuedSession> {
    const inBody = client === "MOBILE";
    const token = randomBytes(32).toString("base64url");
    const hours = this.config.get(inBody ? "auth.mobileSessionTtlHours" : "auth.sessionTtlHours", { infer: true });
    const ttlMs = hours * 3600_000;
    const expiresAt = new Date(Date.now() + ttlMs);
    await this.prisma.$transaction([
      // Opportunistic cleanup of this user's expired sessions.
      this.prisma.session.deleteMany({ where: { userId: user.id, expiresAt: { lte: new Date() } } }),
      this.prisma.session.create({ data: { tokenHash: hashToken(token), userId: user.id, expiresAt } }),
      this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }),
    ]);
    const response: AuthResponseDto = { user: toUserDto(user), redirectTo: homeFor(user.role) };
    if (inBody) Object.assign(response, { token, expiresAt: expiresAt.toISOString() });
    return { token, expiresAt, inBody, response };
  }
}
