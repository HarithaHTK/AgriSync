import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { GeminiService } from "../assistant/gemini.service.js";
import type { SystemSettings, User } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { AiSettingsDto, UpdateAiSettingsDto } from "./dto/ai-settings.dto.js";

/** AI features an admin can switch off for everyone. MCP doesn't use Gemini; the other three do. */
export const AI_FEATURES = ["assistant", "chat", "briefs", "mcp"] as const;
export type AiFeature = (typeof AI_FEATURES)[number];

export type EffectiveAi = Record<AiFeature, boolean> & { configured: boolean };

const FEATURE_NAMES: Record<AiFeature, string> = {
  assistant: "The AI assistant",
  chat: "AI chat",
  briefs: "AI briefs",
  mcp: "The MCP server",
};

const SETTINGS_ID = 1;
const CACHE_MS = 10_000;

type Switches = Pick<SystemSettings, "aiEnabled" | "mcpEnabled" | "briefsEnabled" | "chatEnabled" | "assistantEnabled">;
const ALL_ON: Switches = { aiEnabled: true, mcpEnabled: true, briefsEnabled: true, chatEnabled: true, assistantEnabled: true };

/**
 * System-wide AI switches (Manage AI page). Read on every AI request, so the row is cached briefly; an update clears
 * the cache at once on this instance (other instances catch up within CACHE_MS).
 */
@Injectable()
export class AiSettingsService {
  private cache: { at: number; row: SystemSettings | null } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly gemini: GeminiService,
  ) {}

  /** Whether each feature works right now: master switch, its own switch, and (Gemini features) a Gemini setup. */
  async effective(): Promise<EffectiveAi> {
    const s = (await this.row()) ?? ALL_ON;
    const configured = this.gemini.enabled;
    const on = (flag: boolean, needsGemini: boolean) => s.aiEnabled && flag && (!needsGemini || configured);
    return {
      configured,
      assistant: on(s.assistantEnabled, true),
      chat: on(s.chatEnabled, true),
      briefs: on(s.briefsEnabled, true),
      mcp: on(s.mcpEnabled, false),
    };
  }

  /** Throws 503 when the feature is off (by an admin, or because Gemini isn't set up). */
  async assertOn(feature: AiFeature): Promise<void> {
    const effective = await this.effective();
    if (effective[feature]) return;
    if (feature !== "mcp" && !effective.configured) {
      throw new ServiceUnavailableException("The AI assistant isn't set up on this server.");
    }
    throw new ServiceUnavailableException(`${FEATURE_NAMES[feature]} has been turned off by an administrator.`);
  }

  async get(): Promise<AiSettingsDto> {
    const row = await this.prisma.systemSettings.findUnique({
      where: { id: SETTINGS_ID },
      include: { updatedBy: { select: { firstName: true, lastName: true } } },
    });
    const s = row ?? ALL_ON;
    return {
      aiEnabled: s.aiEnabled,
      mcpEnabled: s.mcpEnabled,
      briefsEnabled: s.briefsEnabled,
      chatEnabled: s.chatEnabled,
      assistantEnabled: s.assistantEnabled,
      effective: await this.effective(),
      updatedAt: row?.updatedAt.toISOString() ?? null,
      updatedBy: row?.updatedBy ? `${row.updatedBy.firstName} ${row.updatedBy.lastName}` : null,
    };
  }

  async update(actor: User, dto: UpdateAiSettingsDto): Promise<AiSettingsDto> {
    await this.prisma.systemSettings.upsert({
      where: { id: SETTINGS_ID },
      create: { id: SETTINGS_ID, ...dto, updatedById: actor.id },
      update: { ...dto, updatedById: actor.id },
    });
    this.cache = null;
    return this.get();
  }

  private async row(): Promise<SystemSettings | null> {
    if (this.cache && Date.now() - this.cache.at < CACHE_MS) return this.cache.row;
    const row = await this.prisma.systemSettings.findUnique({ where: { id: SETTINGS_ID } });
    this.cache = { at: Date.now(), row };
    return row;
  }
}
