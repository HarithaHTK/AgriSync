import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { AuthGuard, CurrentUser, Roles } from "../auth/auth.guard.js";
import { SESSION_COOKIE } from "../auth/auth.service.js";
import { CreatedInviteDto, CreateInviteDto, InviteDto } from "../auth/dto/invite.dto.js";
import { InvitesService } from "../auth/invites.service.js";
import type { User } from "../generated/prisma/client.js";

@ApiTags("admin")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not an admin." })
@UseGuards(AuthGuard)
@Roles("ADMIN")
@Controller("admin/invites")
export class InvitesController {
  constructor(private readonly invites: InvitesService) {}

  @Get()
  @ApiOperation({ summary: "List pending account invites (admin only)", description: "Not yet accepted, revoked or expired." })
  @ApiOkResponse({ type: [InviteDto] })
  list(): Promise<InviteDto[]> {
    return this.invites.listPending();
  }

  @Post()
  @ApiOperation({
    summary: "Invite someone to create an account (admin only)",
    description:
      "Returns a one-time `token` for the sign-up link (portal: /invite/<token>); share it with the person. " +
      "A newer invite for the same email replaces the older one.",
  })
  @ApiCreatedResponse({ type: CreatedInviteDto })
  @ApiBadRequestResponse({ description: "Validation failed." })
  @ApiConflictResponse({ description: "An account with this email already exists." })
  create(@CurrentUser() actor: User, @Body() dto: CreateInviteDto): Promise<CreatedInviteDto> {
    return this.invites.create(actor, dto);
  }

  @Post(":id/renew")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Make a new link for an invite (admin only)", description: "Resets the expiry. The old link stops working." })
  @ApiOkResponse({ type: CreatedInviteDto })
  @ApiNotFoundResponse({ description: "No such invite, or it was accepted or revoked." })
  renew(@Param("id", new ParseUUIDPipe()) id: string): Promise<CreatedInviteDto> {
    return this.invites.renew(id);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Revoke an invite (admin only)" })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: "No such invite, or it was accepted or revoked." })
  revoke(@Param("id", new ParseUUIDPipe()) id: string): Promise<void> {
    return this.invites.revoke(id);
  }
}
