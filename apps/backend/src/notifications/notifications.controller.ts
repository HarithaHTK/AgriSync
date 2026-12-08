import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from "@nestjs/common";
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { AuthGuard, CurrentUser, Roles } from "../auth/auth.guard.js";
import { SESSION_COOKIE } from "../auth/auth.service.js";
import type { User } from "../generated/prisma/client.js";
import {
  ListNotificationsQueryDto,
  NotificationDto,
  NotificationPageDto,
  NotificationSettingsDto,
  UnreadCountDto,
  UpdateNotificationSettingDto,
} from "./dto/notification.dto.js";
import { NotificationsService } from "./notifications.service.js";

@ApiTags("notifications")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER", "SUPPLIER")
@Controller("notifications")
export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: "My notifications, newest first", description: "Writes any reminders that have become due." })
  @ApiOkResponse({ type: NotificationPageDto })
  list(@CurrentUser() user: User, @Query() query: ListNotificationsQueryDto): Promise<NotificationPageDto> {
    return this.service.list(user, query.before);
  }

  @Get("unread-count")
  @ApiOperation({ summary: "How many I haven't read", description: "Writes any reminders that have become due." })
  @ApiOkResponse({ type: UnreadCountDto })
  unreadCount(@CurrentUser() user: User): Promise<UnreadCountDto> {
    return this.service.unreadCount(user);
  }

  @Post("read-all")
  @HttpCode(200)
  @ApiOperation({ summary: "Mark all as read" })
  @ApiOkResponse({ type: UnreadCountDto })
  markAllRead(@CurrentUser() user: User): Promise<UnreadCountDto> {
    return this.service.markAllRead(user);
  }

  @Post(":id/read")
  @HttpCode(200)
  @ApiOperation({ summary: "Mark one as read" })
  @ApiOkResponse({ type: NotificationDto })
  @ApiNotFoundResponse({ description: "Not one of your notifications." })
  markRead(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string): Promise<NotificationDto> {
    return this.service.markRead(user, id);
  }

  @Get("settings")
  @ApiOperation({ summary: "Which categories I get" })
  @ApiOkResponse({ type: NotificationSettingsDto })
  settings(@CurrentUser() user: User): Promise<NotificationSettingsDto> {
    return this.service.settings(user);
  }

  @Patch("settings")
  @ApiOperation({ summary: "Switch a category on or off", description: "Nothing is written for a category while it is off." })
  @ApiOkResponse({ type: NotificationSettingsDto })
  updateSetting(@CurrentUser() user: User, @Body() dto: UpdateNotificationSettingDto): Promise<NotificationSettingsDto> {
    return this.service.updateSetting(user, dto);
  }
}
