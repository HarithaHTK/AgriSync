import { ApiProperty, ApiPropertyOptional, ApiSchema } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from "class-validator";
import { CLIENT_TYPES, type ClientType } from "../../auth/dto/auth.dto.js";

export const MAX_MESSAGES = 30;
export const MAX_MESSAGE_CHARS = 4000;
export const ASSISTANT_ROLES = ["user", "model"] as const;

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
const PATH_PROP = {
  example: "/seller/insights/market",
  maxLength: 200,
  description: "The portal page the user has open. The server works out what the page shows from it.",
};
const IsPortalPath = () => Matches(/^\/[A-Za-z0-9/_\-?=&.%#]*$/, { message: "Path must be a portal path such as /seller/orders." });

@ApiSchema({ name: "AssistantMessage" })
export class AssistantMessageDto {
  @ApiProperty({ enum: ASSISTANT_ROLES, description: "user: the person; model: the assistant." })
  @IsIn(ASSISTANT_ROLES, { message: "Message role must be user or model." })
  role: (typeof ASSISTANT_ROLES)[number];

  @ApiProperty({ example: "Which products are short this week?", maxLength: MAX_MESSAGE_CHARS })
  @MaxLength(MAX_MESSAGE_CHARS, { message: `A message can be at most ${MAX_MESSAGE_CHARS} characters.` })
  @IsNotEmpty({ message: "Message text can't be empty." })
  @IsString({ message: "Message text must be text." })
  text: string;
}

@ApiSchema({ name: "AssistantChatRequest" })
export class AssistantChatDto {
  @ApiProperty({ type: [AssistantMessageDto], maxItems: MAX_MESSAGES, description: "The conversation so far, oldest first, ending with the user's new message." })
  @ValidateNested({ each: true })
  @Type(() => AssistantMessageDto)
  @ArrayMaxSize(MAX_MESSAGES, { message: `Send at most the last ${MAX_MESSAGES} messages.` })
  @ArrayMinSize(1, { message: "Send at least one message." })
  @IsArray({ message: "Messages must be a list." })
  messages: AssistantMessageDto[];

  @ApiPropertyOptional(PATH_PROP)
  @IsOptional()
  @IsPortalPath()
  @MaxLength(200, { message: "Path is too long." })
  @IsString({ message: "Path must be text." })
  path?: string;

  @ApiPropertyOptional({
    enum: CLIENT_TYPES,
    enumName: "ClientType",
    description: "Send `MOBILE` from the mobile app: the assistant then explains things by the app's screens. `path` is ignored.",
  })
  @IsOptional()
  @IsIn(CLIENT_TYPES, { message: "Client must be MOBILE." })
  client?: ClientType;
}

@ApiSchema({ name: "AssistantGreetingRequest" })
export class AssistantGreetingRequestDto {
  @ApiPropertyOptional(PATH_PROP)
  @IsOptional()
  @IsPortalPath()
  @MaxLength(200, { message: "Path is too long." })
  @IsString({ message: "Path must be text." })
  path?: string;
}

@ApiSchema({ name: "AssistantStatus" })
export class AssistantStatusDto {
  @ApiProperty({
    description:
      "Whether the AI assistant can be used: Gemini is configured and an admin hasn't turned the assistant (or all AI) off. " +
      "False hides the assistant.",
  })
  enabled: boolean;
  @ApiProperty({
    description:
      "Whether to show this user AI briefs: briefs are on for the system, they aren't an admin, and they haven't turned briefs off.",
  })
  briefs: boolean;
  @ApiPropertyOptional({ description: "Whether saved AI chats (the AI chat page) can be used." })
  chat?: boolean;
  @ApiPropertyOptional({ description: "Whether the MCP server is on for this user (never for admins)." })
  mcp?: boolean;
  @ApiPropertyOptional({ description: "Whether Gemini is configured on this server, whatever the admin switches say." })
  configured?: boolean;
}

@ApiSchema({ name: "AssistantChatResponse" })
export class AssistantChatResponseDto {
  @ApiProperty({ description: "The assistant's answer (light markdown: bold and bullet lists)." }) reply: string;
  @ApiProperty({ type: [String], example: ["get_market_insights"], description: "Insights tools the assistant read to answer." }) toolsUsed: string[];
}

@ApiSchema({ name: "AssistantGreeting" })
export class AssistantGreetingDto {
  @ApiProperty({ example: "Good morning Nimal! Need a hand checking which products are short this week?" }) greeting: string;
}

@ApiSchema({ name: "DailyBrief", description: "Today's AI brief on the market, business and stocks, for the dashboard." })
export class DailyBriefDto {
  @ApiProperty({ example: "Sunday, 6 December 2026" }) date: string;
  @ApiProperty({ format: "date-time" }) generatedAt: string;
  @ApiProperty({ example: "Carrots are short across the market this week." }) headline: string;
  @ApiProperty() market: string;
  @ApiProperty() business: string;
  @ApiProperty() stocks: string;
  @ApiPropertyOptional({ description: "Suppliers only: 1–2 sentences on their produce (harvests coming, sold ahead, crops at risk)." })
  produce?: string;
  @ApiPropertyOptional({ description: "1–2 sentences on the weather at the user's saved places: rain, heat or floods ahead." })
  weather?: string;
}

@ApiSchema({ name: "MarketBrief", description: "A detailed AI brief for the Market page: demand, supply, prices and what to do." })
export class MarketBriefDto {
  @ApiProperty({ example: "Monday, 7 December 2026" }) date: string;
  @ApiProperty({ format: "date-time" }) generatedAt: string;
  @ApiProperty({ example: "Carrots are short: buyers still need 860 kg this week." }) headline: string;
  @ApiProperty({ description: "What is needed most, by product." }) demand: string;
  @ApiProperty({ description: "What is for sale now and what is coming." }) supply: string;
  @ApiProperty({ description: "Asking prices in LKR." }) prices: string;
  @ApiProperty({ type: [String], description: "2–4 specific actions for this user." }) opportunities: string[];
  @ApiProperty({ description: "A risk to watch." }) watch: string;
}

/** The Insights tabs that have a brief, in menu order. */
/** Insights tabs with a brief. "produce" is for suppliers only. */
export const INSIGHTS_BRIEF_TABS = ["business", "stocks", "market", "weather", "produce"] as const;
export type InsightsBriefTab = (typeof INSIGHTS_BRIEF_TABS)[number];

@ApiSchema({ name: "InsightsBriefSection" })
export class InsightsBriefSectionDto {
  @ApiProperty({ example: "sales", description: "Stable key for the section, e.g. to pick an icon." }) key: string;
  @ApiProperty({ example: "Sales & profit" }) label: string;
  @ApiProperty({ description: "Two or three sentences." }) text: string;
}

@ApiSchema({ name: "InsightsBrief", description: "A detailed AI brief for one Insights tab: three sections, what to do and a risk to watch." })
export class InsightsBriefDto {
  @ApiProperty({ enum: INSIGHTS_BRIEF_TABS }) tab: InsightsBriefTab;
  @ApiProperty({ example: "Monday, 7 December 2026" }) date: string;
  @ApiProperty({ format: "date-time" }) generatedAt: string;
  @ApiProperty({ example: "Carrot stock earned LKR 42,000 profit this month, but 18% was wasted." }) headline: string;
  @ApiProperty({ type: [InsightsBriefSectionDto], description: "Three sections, fixed per tab." }) sections: InsightsBriefSectionDto[];
  @ApiProperty({ type: [String], description: "2–4 specific actions for this user." }) actions: string[];
  @ApiProperty({ description: "A risk to watch." }) watch: string;
}

/** The Selling pages that have a brief, in menu order. "produce" (My produce) is for suppliers only. */
export const SELLING_BRIEF_PAGES = ["stocks", "orders", "requests", "produce"] as const;
export type SellingBriefPage = (typeof SELLING_BRIEF_PAGES)[number];

@ApiSchema({
  name: "SellingBrief",
  description: "A detailed AI brief for one Selling page (My stocks, Orders, My requests, My produce): three sections, what to do and a risk to watch.",
})
export class SellingBriefDto {
  @ApiProperty({ enum: SELLING_BRIEF_PAGES }) page: SellingBriefPage;
  @ApiProperty({ example: "Monday, 7 December 2026" }) date: string;
  @ApiProperty({ format: "date-time" }) generatedAt: string;
  @ApiProperty({ example: "Two orders are due this week and 40 kg of carrots still needs a source." }) headline: string;
  @ApiProperty({ type: [InsightsBriefSectionDto], description: "Three sections, fixed per page." }) sections: InsightsBriefSectionDto[];
  @ApiProperty({ type: [String], description: "2–4 specific actions for this user." }) actions: string[];
  @ApiProperty({ description: "A risk to watch." }) watch: string;
}

const REFRESH_VALUES = ["true", "false", "1", "0"] as const;

/** Query for the brief endpoints. */
@ApiSchema({ name: "BriefQuery" })
export class BriefQueryDto {
  @ApiPropertyOptional({
    enum: REFRESH_VALUES,
    description:
      "true: write the brief again instead of using the cached one (a brief written in the last 30 seconds is " +
      "returned as is, so repeated presses don't cost extra).",
  })
  @IsOptional()
  @IsIn(REFRESH_VALUES, { message: "refresh must be true or false." })
  refresh?: (typeof REFRESH_VALUES)[number];
}

/** Whether a brief request asked for a new brief. */
export const wantsRefresh = (q: BriefQueryDto | undefined) => q?.refresh === "true" || q?.refresh === "1";
