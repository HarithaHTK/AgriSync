import { Body, Controller, Get, HttpCode, Post, UseGuards } from "@nestjs/common";
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { AuthGuard, CurrentUser, Roles } from "../auth/auth.guard.js";
import { SESSION_COOKIE } from "../auth/auth.service.js";
import type { User } from "../generated/prisma/client.js";
import { AssistantService } from "./assistant.service.js";
import {
  AssistantChatDto,
  AssistantChatResponseDto,
  AssistantGreetingDto,
  AssistantGreetingRequestDto,
  AssistantStatusDto,
  DailyBriefDto,
  MarketBriefDto,
} from "./dto/assistant.dto.js";

const NOT_SET_UP = { description: "The AI assistant isn't set up on this server (no Gemini configuration)." };
const GEMINI_FAILED = { description: "Gemini didn't answer; try again." };

/** The in-portal AI assistant (Gemini): chat that knows the open page, a sign-in greeting, and the daily brief. */
@ApiTags("assistant")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@UseGuards(AuthGuard)
@Controller("assistant")
export class AssistantController {
  constructor(private readonly assistant: AssistantService) {}

  @Get("status")
  @ApiOperation({ summary: "Whether the AI assistant is available" })
  @ApiOkResponse({ type: AssistantStatusDto })
  status(): AssistantStatusDto {
    return { enabled: this.assistant.enabled };
  }

  @Post("greeting")
  @HttpCode(200)
  @ApiOperation({ summary: "A short greeting after sign-in that offers help", description: "Falls back to a fixed greeting if Gemini fails." })
  @ApiOkResponse({ type: AssistantGreetingDto })
  @ApiBadRequestResponse({ description: "Invalid path." })
  @ApiServiceUnavailableResponse(NOT_SET_UP)
  greeting(@CurrentUser() user: User, @Body() body: AssistantGreetingRequestDto): Promise<AssistantGreetingDto> {
    return this.assistant.greeting(user, body.path);
  }

  @Post("chat")
  @HttpCode(200)
  @ApiOperation({
    summary: "One chat turn with the assistant",
    description:
      "Send the conversation so far and the page the user has open. The assistant reads the user's own insights " +
      "(the same read-only tools as the MCP server) to answer. Nothing is stored on the server.",
  })
  @ApiOkResponse({ type: AssistantChatResponseDto })
  @ApiBadRequestResponse({ description: "Invalid messages or path." })
  @ApiServiceUnavailableResponse(NOT_SET_UP)
  @ApiBadGatewayResponse(GEMINI_FAILED)
  chat(@CurrentUser() user: User, @Body() body: AssistantChatDto): Promise<AssistantChatResponseDto> {
    return this.assistant.chat(user, body.messages, body.path);
  }

  @Get("brief")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({ summary: "Today's brief on market, business and stocks", description: "Cached per user for a while (ASSISTANT_BRIEF_CACHE_MINUTES)." })
  @ApiOkResponse({ type: DailyBriefDto })
  @ApiServiceUnavailableResponse(NOT_SET_UP)
  @ApiBadGatewayResponse(GEMINI_FAILED)
  brief(@CurrentUser() user: User): Promise<DailyBriefDto> {
    return this.assistant.dailyBrief(user);
  }

  @Get("market-brief")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "A detailed brief for the Market page",
    description:
      "Demand, supply, prices, opportunities for you and a risk to watch, written from the same market tools the MCP " +
      "server offers (market insights, open demands, open offers). Cached per user for a while (ASSISTANT_BRIEF_CACHE_MINUTES).",
  })
  @ApiOkResponse({ type: MarketBriefDto })
  @ApiServiceUnavailableResponse(NOT_SET_UP)
  @ApiBadGatewayResponse(GEMINI_FAILED)
  marketBrief(@CurrentUser() user: User): Promise<MarketBriefDto> {
    return this.assistant.marketBrief(user);
  }
}
