import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseEnumPipe, Post, Query, UseGuards } from "@nestjs/common";
import { RequireAi } from "../ai-settings/ai-feature.guard.js";
import { AiSettingsService } from "../ai-settings/ai-settings.service.js";
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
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
  BriefQueryDto,
  DailyBriefDto,
  INSIGHTS_BRIEF_TABS,
  InsightsBriefDto,
  type InsightsBriefTab,
  MarketBriefDto,
  SELLING_BRIEF_PAGES,
  SellingBriefDto,
  type SellingBriefPage,
  wantsRefresh,
} from "./dto/assistant.dto.js";

const NOT_SET_UP = { description: "The AI assistant isn't set up on this server (no Gemini configuration)." };
const TAB_ENUM = Object.fromEntries(INSIGHTS_BRIEF_TABS.map((t) => [t, t]));
const parseTab = new ParseEnumPipe(TAB_ENUM, {
  exceptionFactory: () => new BadRequestException(`Tab must be one of: ${INSIGHTS_BRIEF_TABS.join(", ")}.`),
});
const PAGE_ENUM = Object.fromEntries(SELLING_BRIEF_PAGES.map((p) => [p, p]));
const parsePage = new ParseEnumPipe(PAGE_ENUM, {
  exceptionFactory: () => new BadRequestException(`Page must be one of: ${SELLING_BRIEF_PAGES.join(", ")}.`),
});
const GEMINI_FAILED = { description: "Gemini didn't answer; try again." };

/** The in-portal AI assistant (Gemini): chat that knows the open page, a sign-in greeting, and the daily brief. */
@ApiTags("assistant")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@UseGuards(AuthGuard)
@Controller("assistant")
export class AssistantController {
  constructor(
    private readonly assistant: AssistantService,
    private readonly aiSettings: AiSettingsService,
  ) {}

  @Get("status")
  @ApiOperation({ summary: "Whether the AI assistant is available" })
  @ApiOkResponse({ type: AssistantStatusDto })
  async status(@CurrentUser() user: User): Promise<AssistantStatusDto> {
    const ai = await this.aiSettings.effective();
    return {
      enabled: ai.assistant,
      briefs: ai.briefs && user.role !== "ADMIN" && user.aiBriefs,
      chat: ai.chat,
      mcp: ai.mcp && user.role !== "ADMIN",
      configured: ai.configured,
    };
  }

  @Post("greeting")
  @RequireAi("assistant")
  @HttpCode(200)
  @ApiOperation({ summary: "A short greeting after sign-in that offers help", description: "Falls back to a fixed greeting if Gemini fails." })
  @ApiOkResponse({ type: AssistantGreetingDto })
  @ApiBadRequestResponse({ description: "Invalid path." })
  @ApiServiceUnavailableResponse(NOT_SET_UP)
  greeting(@CurrentUser() user: User, @Body() body: AssistantGreetingRequestDto): Promise<AssistantGreetingDto> {
    return this.assistant.greeting(user, body.path);
  }

  @Post("chat")
  @RequireAi("assistant")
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
    return this.assistant.chat(user, body.messages, body.path, body.client);
  }

  @Get("brief")
  @RequireAi("briefs")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({ summary: "Today's brief on market, business and stocks", description: "Cached per user for a while (ASSISTANT_BRIEF_CACHE_MINUTES)." })
  @ApiOkResponse({ type: DailyBriefDto })
  @ApiServiceUnavailableResponse(NOT_SET_UP)
  @ApiBadGatewayResponse(GEMINI_FAILED)
  brief(@CurrentUser() user: User, @Query() q: BriefQueryDto): Promise<DailyBriefDto> {
    return this.assistant.dailyBrief(user, wantsRefresh(q));
  }

  @Get("market-brief")
  @RequireAi("briefs")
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
  marketBrief(@CurrentUser() user: User, @Query() q: BriefQueryDto): Promise<MarketBriefDto> {
    return this.assistant.marketBrief(user, wantsRefresh(q));
  }

  @Get("insights-brief/:tab")
  @RequireAi("briefs")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "A detailed brief for one Insights tab",
    description:
      "Headline, three sections, 2–4 actions for you and a risk to watch, written from that tab's MCP insights tools: " +
      "business (get_business_finance), stocks (get_stock_insights, list_stock_lots), market (get_market_insights), " +
      "weather (get_weather, get_flood_warnings for your places), produce, suppliers only (list_my_produce_plans, " +
      "get_weather, get_flood_warnings). Cached per user and tab for a while (ASSISTANT_BRIEF_CACHE_MINUTES).",
  })
  @ApiParam({ name: "tab", enum: INSIGHTS_BRIEF_TABS })
  @ApiOkResponse({ type: InsightsBriefDto })
  @ApiBadRequestResponse({ description: "Unknown tab." })
  @ApiForbiddenResponse({ description: "Admins, or produce for anyone but a supplier." })
  @ApiServiceUnavailableResponse(NOT_SET_UP)
  @ApiBadGatewayResponse(GEMINI_FAILED)
  insightsBrief(@CurrentUser() user: User, @Param("tab", parseTab) tab: InsightsBriefTab, @Query() q: BriefQueryDto): Promise<InsightsBriefDto> {
    return this.assistant.insightsBrief(user, tab, wantsRefresh(q));
  }

  @Get("selling-brief/:page")
  @RequireAi("briefs")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "A detailed brief for one Selling page",
    description:
      "Headline, three sections, 2–4 actions for you and a risk to watch, written from that page's MCP tools: " +
      "stocks / My stocks (list_stock_lots, get_stock_insights, list_my_offers), orders (list_my_orders), " +
      "requests (list_my_requests), produce / My produce, suppliers only (list_my_produce_plans, list_my_offers, " +
      "get_weather and get_flood_warnings for your places). " +
      "Cached per user and page for a while (ASSISTANT_BRIEF_CACHE_MINUTES).",
  })
  @ApiParam({ name: "page", enum: SELLING_BRIEF_PAGES })
  @ApiOkResponse({ type: SellingBriefDto })
  @ApiBadRequestResponse({ description: "Unknown page." })
  @ApiForbiddenResponse({ description: "Admins, or produce for anyone but a supplier." })
  @ApiServiceUnavailableResponse(NOT_SET_UP)
  @ApiBadGatewayResponse(GEMINI_FAILED)
  sellingBrief(@CurrentUser() user: User, @Param("page", parsePage) page: SellingBriefPage, @Query() q: BriefQueryDto): Promise<SellingBriefDto> {
    return this.assistant.sellingBrief(user, page, wantsRefresh(q));
  }
}
