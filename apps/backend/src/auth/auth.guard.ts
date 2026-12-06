import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import type { User } from "../generated/prisma/client.js";
import { AuthService, SESSION_COOKIE } from "./auth.service.js";
import type { RoleName } from "./dto/auth.dto.js";

type AuthedRequest = Request & { user?: User };

/** Reads one cookie from the raw Cookie header (avoids a cookie-parser dependency). */
export function readCookie(req: Request, name: string): string | undefined {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return undefined;
}

export interface SessionToken {
  token: string | undefined;
  /** True when it came from `Authorization: Bearer` (mobile), false when from the cookie (portal). */
  bearer: boolean;
}

/** The session token of a request: `Authorization: Bearer` if sent, otherwise the cookie. */
export function readSessionToken(req: Request): SessionToken {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? "");
  if (m) return { token: m[1], bearer: true };
  return { token: readCookie(req, SESSION_COOKIE), bearer: false };
}

const ROLES_KEY = "roles";
/** Restricts a route (or controller) to the given roles. Implies authentication. */
export const Roles = (...roles: RoleName[]) => SetMetadata(ROLES_KEY, roles);

/** The authenticated user, set by AuthGuard. */
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<AuthedRequest>().user!,
);

/** Requires a valid session (cookie or bearer token); enforces @Roles(...) when present. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const { token, bearer } = readSessionToken(req);
    const user = await this.auth.userForToken(token, bearer);
    if (!user) throw new UnauthorizedException("Not signed in.");
    req.user = user;

    const roles = this.reflector.getAllAndOverride<RoleName[] | undefined>(ROLES_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (roles?.length && !roles.includes(user.role)) {
      throw new ForbiddenException("You don't have access to this resource.");
    }
    return true;
  }
}
