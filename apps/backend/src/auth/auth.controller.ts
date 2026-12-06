import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post, Req, Res, UseGuards } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiBearerAuth,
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
import { AuthGuard, CurrentUser, readSessionToken } from "./auth.guard.js";
import { AuthService, homeFor, type IssuedSession, SESSION_COOKIE, toUserDto } from "./auth.service.js";
import {
  AuthResponseDto,
  ChangePasswordDto,
  LoginDto,
  RegisterDto,
  UpdateProfileDto,
  UserDto,
} from "./dto/auth.dto.js";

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
    description: "Creates a BUYER, SELLER or SUPPLIER account.",
  })
  @ApiCreatedResponse({ type: AuthResponseDto, description: "Signed in; sets the session cookie, or returns `token` when `client` is `MOBILE`." })
  @ApiBadRequestResponse({ description: "Validation failed." })
  @ApiConflictResponse({ description: "Email already registered." })
  async register(@Body() dto: RegisterDto, @Res({ passthrough: true }) res: Response): Promise<AuthResponseDto> {
    return this.withCookie(res, await this.auth.register(dto));
  }

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Sign in with email and password" })
  @ApiOkResponse({ type: AuthResponseDto, description: "Signed in; sets the session cookie, or returns `token` when `client` is `MOBILE`." })
  @ApiUnauthorizedResponse({ description: "Invalid email or password." })
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response): Promise<AuthResponseDto> {
    return this.withCookie(res, await this.auth.login(dto));
  }

  @Post("logout")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Sign out (revokes the session and clears the cookie)" })
  @ApiNoContentResponse()
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(readSessionToken(req).token);
    res.clearCookie(SESSION_COOKIE, this.cookieOptions());
  }

  @Get("me")
  @UseGuards(AuthGuard)
  @ApiCookieAuth(SESSION_COOKIE)
  @ApiBearerAuth()
  @ApiOperation({ summary: "The signed-in user" })
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiUnauthorizedResponse({ description: "Not signed in." })
  me(@CurrentUser() user: User): AuthResponseDto {
    return { user: toUserDto(user), redirectTo: homeFor(user.role) };
  }

  @Patch("me")
  @UseGuards(AuthGuard)
  @ApiCookieAuth(SESSION_COOKIE)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Update your profile",
    description: "Changes your first name, last name or email. Changing the email needs `currentPassword`. Role can't be changed.",
  })
  @ApiOkResponse({ type: UserDto })
  @ApiBadRequestResponse({ description: "Validation failed, or the current password is missing or wrong." })
  @ApiUnauthorizedResponse({ description: "Not signed in." })
  @ApiConflictResponse({ description: "Email already registered." })
  updateProfile(@CurrentUser() user: User, @Body() dto: UpdateProfileDto): Promise<UserDto> {
    return this.auth.updateProfile(user, dto);
  }

  @Post("me/password")
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(AuthGuard)
  @ApiCookieAuth(SESSION_COOKIE)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Change your password", description: "Signs out your other sessions; this one stays signed in." })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ description: "Validation failed, or the current password is wrong." })
  @ApiUnauthorizedResponse({ description: "Not signed in." })
  async changePassword(@CurrentUser() user: User, @Req() req: Request, @Body() dto: ChangePasswordDto): Promise<void> {
    await this.auth.changePassword(user, readSessionToken(req).token, dto);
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
    // The mobile app gets its token in the body, so no cookie is set for it.
    if (!session.inBody) res.cookie(SESSION_COOKIE, session.token, { ...this.cookieOptions(), expires: session.expiresAt });
    return session.response;
  }
}
