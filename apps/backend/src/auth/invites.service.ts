import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { randomBytes } from "node:crypto";
import type { AppConfig } from "../config/configuration.js";
import { Prisma, type User, type UserInvite } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { claimPlaceholder } from "../traders/placeholders.js";
import { AuthService, hashToken, type IssuedSession } from "./auth.service.js";
import type { AcceptInviteDto, CreatedInviteDto, CreateInviteDto, InviteDto, InvitePreviewDto } from "./dto/invite.dto.js";
import { hashPassword } from "./password.js";

type InviteWithSender = UserInvite & { invitedBy: Pick<User, "firstName" | "lastName"> | null };

const NOT_VALID = "This invite link isn't valid any more. Ask an administrator for a new one.";

/** Where a pending invite stands: not accepted, not revoked, not expired. */
const pendingWhere = (): Prisma.UserInviteWhereInput => ({ acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } });

function toInviteDto(i: InviteWithSender): InviteDto {
  return {
    id: i.id,
    email: i.email,
    firstName: i.firstName,
    lastName: i.lastName,
    role: i.role,
    invitedBy: i.invitedBy ? `${i.invitedBy.firstName} ${i.invitedBy.lastName}` : null,
    expiresAt: i.expiresAt.toISOString(),
    createdAt: i.createdAt.toISOString(),
  };
}

/**
 * Admin account invites. An admin invites an email with a role; the invitee opens the one-time link and sets their
 * name and password. Only the token's hash is stored, so a link can't be shown again, only renewed.
 */
@Injectable()
export class InvitesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<AppConfig, true>,
    private readonly auth: AuthService,
  ) {}

  async listPending(): Promise<InviteDto[]> {
    const invites = await this.prisma.userInvite.findMany({
      where: pendingWhere(),
      orderBy: { createdAt: "desc" },
      include: { invitedBy: { select: { firstName: true, lastName: true } } },
    });
    return invites.map(toInviteDto);
  }

  /** Creates an invite, replacing any earlier pending one for the same email. */
  async create(actor: User, dto: CreateInviteDto): Promise<CreatedInviteDto> {
    if (await this.prisma.user.findUnique({ where: { email: dto.email }, select: { id: true } })) {
      throw new ConflictException("An account with this email already exists.");
    }
    const token = newToken();
    const [, invite] = await this.prisma.$transaction([
      this.prisma.userInvite.updateMany({ where: { email: dto.email, ...pendingWhere() }, data: { revokedAt: new Date() } }),
      this.prisma.userInvite.create({
        data: {
          email: dto.email,
          firstName: dto.firstName ?? null,
          lastName: dto.lastName ?? null,
          role: dto.role,
          tokenHash: hashToken(token),
          invitedById: actor.id,
          expiresAt: this.expiry(),
        },
        include: { invitedBy: { select: { firstName: true, lastName: true } } },
      }),
    ]);
    return { invite: toInviteDto(invite), token };
  }

  /** A fresh link and expiry for a pending (or expired) invite; the old link stops working. */
  async renew(id: string): Promise<CreatedInviteDto> {
    const existing = await this.prisma.userInvite.findUnique({ where: { id } });
    if (!existing || existing.acceptedAt || existing.revokedAt) throw new NotFoundException("Invite not found.");
    const token = newToken();
    const invite = await this.prisma.userInvite.update({
      where: { id },
      data: { tokenHash: hashToken(token), expiresAt: this.expiry() },
      include: { invitedBy: { select: { firstName: true, lastName: true } } },
    });
    return { invite: toInviteDto(invite), token };
  }

  async revoke(id: string): Promise<void> {
    const { count } = await this.prisma.userInvite.updateMany({
      where: { id, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (!count) throw new NotFoundException("Invite not found.");
  }

  async preview(token: string): Promise<InvitePreviewDto> {
    const i = await this.findPending(token);
    return { email: i.email, firstName: i.firstName, lastName: i.lastName, role: i.role, expiresAt: i.expiresAt.toISOString() };
  }

  /** Creates the invited account and signs it in. The invite can be used once. */
  async accept(token: string, dto: AcceptInviteDto): Promise<IssuedSession> {
    const invite = await this.findPending(token);
    const passwordHash = await hashPassword(dto.password);
    try {
      const user = await this.prisma.$transaction(async (tx) => {
        // Claim the invite first so two concurrent accepts can't both create an account.
        const { count } = await tx.userInvite.updateMany({
          where: { id: invite.id, ...pendingWhere() },
          data: { acceptedAt: new Date() },
        });
        if (!count) throw new NotFoundException(NOT_VALID);
        const created = await tx.user.create({
          data: { email: invite.email, firstName: dto.firstName, lastName: dto.lastName, passwordHash, role: invite.role },
        });
        await claimPlaceholder(tx, created);
        return created;
      });
      return this.auth.issueSession(user, dto.client);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        throw new ConflictException("An account with this email already exists. Sign in instead.");
      }
      throw e;
    }
  }

  private async findPending(token: string): Promise<UserInvite> {
    const invite = await this.prisma.userInvite.findFirst({ where: { tokenHash: hashToken(token), ...pendingWhere() } });
    if (!invite) throw new NotFoundException(NOT_VALID);
    return invite;
  }

  private expiry(): Date {
    return new Date(Date.now() + this.config.get("auth.inviteTtlHours", { infer: true }) * 3600_000);
  }
}

const newToken = () => randomBytes(32).toString("base64url");
