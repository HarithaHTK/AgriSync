import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res, UseGuards } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import type { Request, Response } from "express";
import type { AppConfig } from "../config/configuration.js";
import type { User } from "../generated/prisma/client.js";
import { AuthGuard, CurrentUser, readCookie } from "./auth.guard.js";
import { AuthService, homeFor, type IssuedSession, SESSION_COOKIE, toUserDto } from "./auth.service.js";
import { AuthResponseDto, LoginDto, RegisterDto } from "./dto/auth.dto.js";

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  @Post("register")
  @ApiOperation({
    summary: "Create a portal account and sign in",
    description: "Creates a BUYER account (SELLER registration is not open yet).",
  })
  @ApiCreatedResponse({ type: AuthResponseDto, description: "Signed in; sets the session cookie." })
  @ApiBadRequestResponse({ description: "Validation failed." })
  @ApiConflictResponse({ description: "Email already registered." })
  async register(@Body() dto: RegisterDto, @Res({ passthrough: true }) res: Response): Promise<AuthResponseDto> {
    return this.withCookie(res, await this.auth.register(dto));
  }

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Sign in with email and password" })
  @ApiOkResponse({ type: AuthResponseDto, description: "Signed in; sets the session cookie." })
  @ApiUnauthorizedResponse({ description: "Invalid email or password." })
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response): Promise<AuthResponseDto> {
    return this.withCookie(res, await this.auth.login(dto));
  }

  @Post("logout")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Sign out (revokes the session and clears the cookie)" })
  @ApiNoContentResponse()
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(readCookie(req, SESSION_COOKIE));
    res.clearCookie(SESSION_COOKIE, this.cookieOptions());
  }

  @Get("me")
  @UseGuards(AuthGuard)
  @ApiCookieAuth(SESSION_COOKIE)
  @ApiOperation({ summary: "The signed-in user" })
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiUnauthorizedResponse({ description: "Not signed in." })
  me(@CurrentUser() user: User): AuthResponseDto {
    return { user: toUserDto(user), redirectTo: homeFor(user.role) };
  }

  private cookieOptions() {
    return {
      httpOnly: true,
      sameSite: "lax" as const,
      secure: this.config.get("auth.secureCookies", { infer: true }),
      path: "/",
    };
  }

  private withCookie(res: Response, session: IssuedSession): AuthResponseDto {
    res.cookie(SESSION_COOKIE, session.token, { ...this.cookieOptions(), expires: session.expiresAt });
    return session.response;
  }
}
