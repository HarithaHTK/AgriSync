import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseEnumPipe, Post, Query, Req, Res, UseGuards } from "@nestjs/common";
import { RequireAi } from "../ai-settings/ai-feature.guard.js";
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import type { Request, Response } from "express";
import { AuthGuard, CurrentUser, Roles } from "../auth/auth.guard.js";
import { SESSION_COOKIE } from "../auth/auth.service.js";
import type { User } from "../generated/prisma/client.js";
import { AssistantService, type BriefJob } from "./assistant.service.js";
import {
  AssistantChatDto,
  BriefQueryDto,
  INSIGHTS_BRIEF_TABS,
  type InsightsBriefTab,
  SELLING_BRIEF_PAGES,
  type SellingBriefPage,
  wantsRefresh,
} from "./dto/assistant.dto.js";
import { streamSse } from "./sse.js";

const NOT_SET_UP = { description: "The AI assistant isn't set up on this server (no Gemini configuration)." };
const parseTab = new ParseEnumPipe(Object.fromEntries(INSIGHTS_BRIEF_TABS.map((t) => [t, t])), {
  exceptionFactory: () => new BadRequestException(`Tab must be one of: ${INSIGHTS_BRIEF_TABS.join(", ")}.`),
});
const parsePage = new ParseEnumPipe(Object.fromEntries(SELLING_BRIEF_PAGES.map((p) => [p, p])), {
  exceptionFactory: () => new BadRequestException(`Page must be one of: ${SELLING_BRIEF_PAGES.join(", ")}.`),
});

const STREAM_NOTE =
  "Server-Sent Events (text/event-stream). Each event has a name and a JSON `data` line. Checks (sign-in, input, " +
  "role, assistant set up) answer with normal HTTP errors before the stream opens; a failure after that is sent as " +
  "`error` {message} and ends the stream. Lines starting with `:` are keep-alive comments.";
const CHAT_EVENTS =
  `${STREAM_NOTE} Events: \`delta\` {text} — the next piece of the reply; \`tool\` {name} — the assistant is reading ` +
  "that data tool; `done` {reply, toolsUsed} — the whole reply (as AssistantChatResponse), last event.";
const BRIEF_EVENTS = (schema: string) =>
  `${STREAM_NOTE} Events: \`partial\` — the ${schema} written so far (missing fields are empty), sent while it's ` +
  `written; \`done\` — the whole ${schema}, last event. A cached brief comes as \`done\` only; \`refresh=true\` writes it again.`;

/**
 * Streaming versions of the assistant's chat and briefs, so the portal can show text while Gemini writes it (and slow
 * answers don't hit proxy timeouts). Same input, checks and caching as the plain endpoints in AssistantController.
 */
@ApiTags("assistant-stream")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@UseGuards(AuthGuard)
@Controller("assistant")
export class AssistantStreamController {
  constructor(private readonly assistant: AssistantService) {}

  @Post("chat/stream")
  @RequireAi("assistant")
  @HttpCode(200)
  @ApiOperation({ summary: "One chat turn with the assistant, streamed as it's written", description: CHAT_EVENTS })
  @ApiProduces("text/event-stream")
  @ApiOkResponse({ description: "The event stream." })
  @ApiBadRequestResponse({ description: "Invalid messages or path." })
  @ApiServiceUnavailableResponse(NOT_SET_UP)
  async chat(@CurrentUser() user: User, @Body() body: AssistantChatDto, @Req() req: Request, @Res() res: Response): Promise<void> {
    this.assistant.assertEnabled();
    await streamSse(req, res, (sink) => this.assistant.chatStream(user, body.messages, body.path, sink, body.client));
  }

  @Get("brief/stream")
  @RequireAi("briefs")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({ summary: "Today's brief, streamed as it's written", description: BRIEF_EVENTS("DailyBrief") })
  @ApiProduces("text/event-stream")
  @ApiOkResponse({ description: "The event stream." })
  @ApiServiceUnavailableResponse(NOT_SET_UP)
  brief(@CurrentUser() user: User, @Query() q: BriefQueryDto, @Req() req: Request, @Res() res: Response): Promise<void> {
    return this.streamBrief(user, this.assistant.dailyBriefJob(user), q, req, res);
  }

  @Get("market-brief/stream")
  @RequireAi("briefs")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({ summary: "The Market page's brief, streamed as it's written", description: BRIEF_EVENTS("MarketBrief") })
  @ApiProduces("text/event-stream")
  @ApiOkResponse({ description: "The event stream." })
  @ApiServiceUnavailableResponse(NOT_SET_UP)
  marketBrief(@CurrentUser() user: User, @Query() q: BriefQueryDto, @Req() req: Request, @Res() res: Response): Promise<void> {
    return this.streamBrief(user, this.assistant.marketBriefJob(user), q, req, res);
  }

  @Get("insights-brief/:tab/stream")
  @RequireAi("briefs")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({ summary: "An Insights tab's brief, streamed as it's written", description: BRIEF_EVENTS("InsightsBrief") })
  @ApiParam({ name: "tab", enum: INSIGHTS_BRIEF_TABS })
  @ApiProduces("text/event-stream")
  @ApiOkResponse({ description: "The event stream." })
  @ApiBadRequestResponse({ description: "Unknown tab." })
  @ApiForbiddenResponse({ description: "Admins, or produce for anyone but a supplier." })
  @ApiServiceUnavailableResponse(NOT_SET_UP)
  insightsBrief(
    @CurrentUser() user: User,
    @Param("tab", parseTab) tab: InsightsBriefTab,
    @Query() q: BriefQueryDto,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    return this.streamBrief(user, this.assistant.insightsBriefJob(user, tab), q, req, res);
  }

  @Get("selling-brief/:page/stream")
  @RequireAi("briefs")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({ summary: "A Selling page's brief, streamed as it's written", description: BRIEF_EVENTS("SellingBrief") })
  @ApiParam({ name: "page", enum: SELLING_BRIEF_PAGES })
  @ApiProduces("text/event-stream")
  @ApiOkResponse({ description: "The event stream." })
  @ApiBadRequestResponse({ description: "Unknown page." })
  @ApiForbiddenResponse({ description: "Admins, or produce for anyone but a supplier." })
  @ApiServiceUnavailableResponse(NOT_SET_UP)
  sellingBrief(
    @CurrentUser() user: User,
    @Param("page", parsePage) page: SellingBriefPage,
    @Query() q: BriefQueryDto,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    return this.streamBrief(user, this.assistant.sellingBriefJob(user, page), q, req, res);
  }

  private streamBrief<T>(user: User, job: BriefJob<T>, q: BriefQueryDto, req: Request, res: Response): Promise<void> {
    return streamSse(req, res, (sink) => this.assistant.briefStream(user, job, sink, wantsRefresh(q)));
  }
}
