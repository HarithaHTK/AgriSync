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
import { UpdateUserDto } from "./dto/update-user.dto.js";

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
  @ApiOkResponse({ type: [UserDto] })
  listUsers(): Promise<UserDto[]> {
    return this.admin.listUsers();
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
