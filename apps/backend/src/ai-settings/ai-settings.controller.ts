import { Body, Controller, Get, Patch, UseGuards } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { AuthGuard, CurrentUser, Roles } from "../auth/auth.guard.js";
import { SESSION_COOKIE } from "../auth/auth.service.js";
import type { User } from "../generated/prisma/client.js";
import { AiSettingsService } from "./ai-settings.service.js";
import { AiSettingsDto, UpdateAiSettingsDto } from "./dto/ai-settings.dto.js";

@ApiTags("admin")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not an admin." })
@UseGuards(AuthGuard)
@Roles("ADMIN")
@Controller("admin/ai-settings")
export class AiSettingsController {
  constructor(private readonly settings: AiSettingsService) {}

  @Get()
  @ApiOperation({ summary: "System-wide AI switches (admin only)" })
  @ApiOkResponse({ type: AiSettingsDto })
  get(): Promise<AiSettingsDto> {
    return this.settings.get();
  }

  @Patch()
  @ApiOperation({
    summary: "Turn AI features on or off for everyone (admin only)",
    description:
      "aiEnabled is the master switch. A feature works only when the master switch and its own switch are on. " +
      "Turning MCP off pauses existing tokens; saved AI chats are kept while chat is off.",
  })
  @ApiOkResponse({ type: AiSettingsDto })
  @ApiBadRequestResponse({ description: "Validation failed." })
  update(@CurrentUser() actor: User, @Body() dto: UpdateAiSettingsDto): Promise<AiSettingsDto> {
    return this.settings.update(actor, dto);
  }
}
