import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query, UseGuards } from "@nestjs/common";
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
import type { User } from "../generated/prisma/client.js";
import { FeedPostDto, ListFeedQueryDto, PublishFeedPostDto } from "./dto/feed.dto.js";
import { FeedService } from "./feed.service.js";

@ApiTags("feed")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@UseGuards(AuthGuard)
@Controller("feed")
export class FeedController {
  constructor(private readonly service: FeedService) {}

  @Get()
  @Roles("SELLER")
  @ApiOperation({
    summary: "The AgriSync feed of buyers' demands",
    description:
      "Every published demand, open ones first, then most recently changed. Closed posts (fulfilled or withdrawn) " +
      "stay listed with their full change history. Buyers are shown by name only.",
  })
  @ApiOkResponse({ type: [FeedPostDto] })
  @ApiBadRequestResponse({ description: "Invalid filter." })
  @ApiForbiddenResponse({ description: "Signed in, but not a seller." })
  list(@Query() query: ListFeedQueryDto): Promise<FeedPostDto[]> {
    return this.service.listFeed(query);
  }

  @Get("mine")
  @Roles("BUYER")
  @ApiOperation({ summary: "Your published posts", description: "Newest first; use demandId to match them to your demands." })
  @ApiOkResponse({ type: [FeedPostDto] })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer." })
  mine(@CurrentUser() user: User): Promise<FeedPostDto[]> {
    return this.service.listMine(user);
  }

  @Post()
  @Roles("BUYER")
  @ApiOperation({
    summary: "Publish one of your demands to the feed",
    description:
      "Sellers see what's still needed (quantity minus everything arranged). The post updates as you edit the demand " +
      "and its supplies (pending supplies still count as needed), and closes once suppliers have agreed to or " +
      "delivered the whole quantity.",
  })
  @ApiCreatedResponse({ type: FeedPostDto })
  @ApiBadRequestResponse({ description: "Not one of your demands, or it's already fulfilled." })
  @ApiConflictResponse({ description: "The demand is already published." })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer." })
  publish(@CurrentUser() user: User, @Body() dto: PublishFeedPostDto): Promise<FeedPostDto> {
    return this.service.publish(user, dto.demandId);
  }

  @Delete(":id")
  @Roles("BUYER")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Remove one of your posts from the feed",
    description: "Sellers no longer see it, history included. The demand stays and can be published again.",
  })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: "No such post of yours." })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer." })
  remove(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string): Promise<void> {
    return this.service.remove(user, id);
  }
}
