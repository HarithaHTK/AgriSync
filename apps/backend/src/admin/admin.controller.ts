import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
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
import { UserDto } from "../auth/dto/auth.dto.js";
import type { User } from "../generated/prisma/client.js";
import { AdminService } from "./admin.service.js";
import { DashboardService } from "./dashboard.service.js";
import { AdminUserDto, SuspendUserDto } from "./dto/admin-user.dto.js";
import { AdminPlaceholderDto, UpdatePlaceholderDto } from "./dto/admin-placeholder.dto.js";
import { BulkIdsDto, BulkResultDto, BulkSuspendDto } from "./dto/bulk.dto.js";
import { AdminDashboardDto } from "./dto/dashboard.dto.js";
import { UpdateUserDto } from "./dto/update-user.dto.js";
import { PlaceholdersService } from "./placeholders.service.js";

@ApiTags("admin")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not an admin." })
@UseGuards(AuthGuard)
@Roles("ADMIN")
@Controller("admin/users")
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get()
  @ApiOperation({ summary: "List all portal accounts (admin only)" })
  @ApiOkResponse({ type: [AdminUserDto] })
  listUsers(): Promise<AdminUserDto[]> {
    return this.admin.listUsers();
  }

  // Bulk routes come before the :id ones so "bulk" is never read as an id.

  @Post("bulk/suspend")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Suspend several users (admin only)",
    description:
      "Same rules as one at a time, per user: never yourself, and never the last active admin. The ones that can be " +
      "suspended are; the rest come back in `failed` with the reason.",
  })
  @ApiOkResponse({ type: BulkResultDto })
  @ApiBadRequestResponse({ description: "No ids, more than 200, or not UUIDs." })
  bulkSuspend(@CurrentUser() actor: User, @Body() dto: BulkSuspendDto): Promise<BulkResultDto> {
    return this.admin.bulkSuspend(actor, dto.ids, dto.reason);
  }

  @Post("bulk/reactivate")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Reactivate several users (admin only)" })
  @ApiOkResponse({ type: BulkResultDto })
  @ApiBadRequestResponse({ description: "No ids, more than 200, or not UUIDs." })
  bulkReactivate(@Body() dto: BulkIdsDto): Promise<BulkResultDto> {
    return this.admin.bulkReactivate(dto.ids);
  }

  @Post("bulk/delete")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Delete several users (admin only)",
    description: "Same rules as one at a time, per user: never yourself, and never the last active admin. Failures come back in `failed`.",
  })
  @ApiOkResponse({ type: BulkResultDto })
  @ApiBadRequestResponse({ description: "No ids, more than 200, or not UUIDs." })
  bulkDelete(@CurrentUser() actor: User, @Body() dto: BulkIdsDto): Promise<BulkResultDto> {
    return this.admin.bulkDelete(actor, dto.ids);
  }

  @Post(":id/suspend")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Suspend a user (admin only)",
    description:
      "Blocks sign-in, ends all of the user's sessions and revokes their MCP tokens. Their data stays. " +
      "An admin can't suspend themselves or the last active admin. Suspending again updates the reason.",
  })
  @ApiOkResponse({ type: AdminUserDto })
  @ApiBadRequestResponse({ description: "Validation failed, suspending yourself, or the last active admin." })
  @ApiNotFoundResponse({ description: "No such user." })
  suspendUser(
    @CurrentUser() actor: User,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: SuspendUserDto,
  ): Promise<AdminUserDto> {
    return this.admin.suspendUser(actor, id, dto);
  }

  @Post(":id/reactivate")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Reactivate a suspended user (admin only)",
    description: "They can sign in again. MCP tokens revoked by the suspension stay revoked.",
  })
  @ApiOkResponse({ type: AdminUserDto })
  @ApiNotFoundResponse({ description: "No such user." })
  reactivateUser(@Param("id", new ParseUUIDPipe()) id: string): Promise<AdminUserDto> {
    return this.admin.reactivateUser(id);
  }

  @Patch(":id")
  @ApiOperation({
    summary: "Edit a user (admin only)",
    description:
      "Changes name, email, role and/or password. An admin can't remove their own admin role, " +
      "and the last admin can't be demoted. Setting a password signs that user out everywhere.",
  })
  @ApiOkResponse({ type: UserDto })
  @ApiBadRequestResponse({ description: "Validation failed, or the change would leave no admin." })
  @ApiNotFoundResponse({ description: "No such user." })
  @ApiConflictResponse({ description: "Email already used by another account." })
  updateUser(
    @CurrentUser() actor: User,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateUserDto,
  ): Promise<UserDto> {
    return this.admin.updateUser(actor, id, dto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Delete a user (admin only)",
    description: "Also ends their sessions. An admin can't delete their own account or the last admin.",
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ description: "Deleting yourself or the last admin." })
  @ApiNotFoundResponse({ description: "No such user." })
  deleteUser(@CurrentUser() actor: User, @Param("id", new ParseUUIDPipe()) id: string): Promise<void> {
    return this.admin.deleteUser(actor, id);
  }
}

@ApiTags("admin")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not an admin." })
@UseGuards(AuthGuard)
@Roles("ADMIN")
@Controller("admin/dashboard")
export class AdminDashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  @ApiOperation({
    summary: "Admin dashboard numbers (admin only)",
    description: "Users, AI status and usage, and marketplace activity. System health is at /api/health.",
  })
  @ApiOkResponse({ type: AdminDashboardDto })
  get(): Promise<AdminDashboardDto> {
    return this.dashboard.dashboard();
  }
}

@ApiTags("admin")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not an admin." })
@UseGuards(AuthGuard)
@Roles("ADMIN")
@Controller("admin/placeholders")
export class AdminPlaceholdersController {
  constructor(private readonly placeholders: PlaceholdersService) {}

  @Get()
  @ApiOperation({
    summary: "Placeholder traders (admin only)",
    description:
      "People users added as traders who aren't on AgriSync yet, most-added first. Invite one with POST " +
      "/api/admin/invites using their email: when they accept, every trader pointing at the placeholder links to them.",
  })
  @ApiOkResponse({ type: [AdminPlaceholderDto] })
  list(): Promise<AdminPlaceholderDto[]> {
    return this.placeholders.list();
  }

  @Post("bulk/delete")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Delete several placeholders (admin only)",
    description: "Users who had them as traders keep those traders as private records. Ones already gone come back in `failed`.",
  })
  @ApiOkResponse({ type: BulkResultDto })
  @ApiBadRequestResponse({ description: "No ids, more than 200, or not UUIDs." })
  bulkRemove(@Body() dto: BulkIdsDto): Promise<BulkResultDto> {
    return this.placeholders.bulkRemove(dto.ids);
  }

  @Patch(":id")
  @ApiOperation({
    summary: "Edit a placeholder (admin only)",
    description:
      "Name, email, phone, location. A new email can't be an AgriSync account's or another placeholder's; traders " +
      "linked to the placeholder get it too. Users' own names and notes for their trader stay as they are.",
  })
  @ApiOkResponse({ type: AdminPlaceholderDto })
  @ApiBadRequestResponse({ description: "Validation failed." })
  @ApiNotFoundResponse({ description: "No such placeholder (it goes once they join)." })
  @ApiConflictResponse({ description: "The email is an AgriSync account's or another placeholder's." })
  update(@Param("id", new ParseUUIDPipe()) id: string, @Body() dto: UpdatePlaceholderDto): Promise<AdminPlaceholderDto> {
    return this.placeholders.update(id, dto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Delete a placeholder (admin only)",
    description:
      "Users who had them as a trader keep that trader and its deals as a private record. It's no longer shared, and " +
      "no longer linked if someone signs up with the email.",
  })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: "No such placeholder (it goes once they join)." })
  remove(@Param("id", new ParseUUIDPipe()) id: string): Promise<void> {
    return this.placeholders.remove(id);
  }
}
