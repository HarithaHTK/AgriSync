import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { GoogleGenAI, type GoogleGenAIOptions } from "@google/genai";
import type { AppConfig } from "../config/configuration.js";

type AssistantConfig = AppConfig["assistant"];

/** Used when Gemini can't tell us the model's input window (Gemini Flash models take about 1M tokens). */
export const DEFAULT_INPUT_TOKEN_LIMIT = 1_048_576;

/** How the assistant reaches Gemini, worked out from config: Vertex AI, a Gemini API key, or not at all. */
export function geminiOptions(c: AssistantConfig): GoogleGenAIOptions | null {
  if (c.vertex) {
    const options: GoogleGenAIOptions = { vertexai: true, location: c.location };
    if (c.project) options.project = c.project;
    if (c.credentialsJson) {
      const credentials = JSON.parse(c.credentialsJson) as { project_id?: string };
      options.googleAuthOptions = { credentials, scopes: ["https://www.googleapis.com/auth/cloud-platform"] };
      options.project ??= credentials.project_id;
    }
    return options;
  }
  if (c.apiKey) return { apiKey: c.apiKey };
  return null;
}

/** The Gemini client (Google Gen AI SDK). `enabled` is false when neither Vertex AI nor an API key is configured. */
@Injectable()
export class GeminiService {
  private readonly logger = new Logger(GeminiService.name);
  private readonly client: GoogleGenAI | null = null;
  readonly model: string;
  readonly backend: "vertex" | "gemini-api" | null = null;
  private tokenLimit: Promise<number> | null = null;

  constructor(config: ConfigService<AppConfig, true>) {
    const c = config.get("assistant", { infer: true });
    this.model = c.model;
    try {
      const options = geminiOptions(c);
      if (options) {
        this.client = new GoogleGenAI(options);
        this.backend = options.vertexai ? "vertex" : "gemini-api";
        this.logger.log(`AI assistant on ${this.backend === "vertex" ? "Vertex AI" : "the Gemini API"} with ${this.model}`);
      }
    } catch (e) {
      this.logger.error("AI assistant is off: invalid Gemini configuration", e instanceof Error ? e.message : String(e));
    }
  }

  get enabled(): boolean {
    return this.client !== null;
  }

  /** Throws 503 when the assistant isn't configured. */
  assertEnabled(): void {
    if (!this.client) throw new ServiceUnavailableException("The AI assistant isn't set up on this server.");
  }

  /** The model's input window in tokens, from Gemini's model info (asked once), or DEFAULT_INPUT_TOKEN_LIMIT. */
  inputTokenLimit(): Promise<number> {
    this.tokenLimit ??= this.ai.models
      .get({ model: this.model })
      .then((m) => (m.inputTokenLimit && m.inputTokenLimit > 0 ? m.inputTokenLimit : DEFAULT_INPUT_TOKEN_LIMIT))
      .catch((e: unknown) => {
        this.logger.warn(`Couldn't read ${this.model}'s input window, using ${DEFAULT_INPUT_TOKEN_LIMIT}: ${e instanceof Error ? e.message : String(e)}`);
        this.tokenLimit = null; // ask again next time
        return DEFAULT_INPUT_TOKEN_LIMIT;
      });
    return this.tokenLimit;
  }

  /** The client; throws 503 when the assistant isn't configured. */
  get ai(): GoogleGenAI {
    this.assertEnabled();
    return this.client!;
  }
}
