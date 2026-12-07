import { Injectable } from "@nestjs/common";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { User } from "../generated/prisma/client.js";
import { isToolBlocked } from "../insights-tools/data-sources.js";
import { INSIGHTS_TOOLS, TOOL_INPUTS, VIEW_HELP } from "../insights-tools/insights-tools.js";
import { InsightsToolsService } from "../insights-tools/insights-tools.service.js";
import type { McpToolInfoDto } from "./dto/mcp.dto.js";

/** The tools the MCP server offers, as listed on the portal's MCP server page. All read-only. */
export const MCP_TOOLS: McpToolInfoDto[] = INSIGHTS_TOOLS.map(({ name, title, tab, description }) => ({ name, title, tab, description }));

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;

/**
 * Builds an MCP server for one signed-in user. Every tool runs through InsightsToolsService, which calls the same
 * service the matching Insights tab uses, with the same user, so an AI tool sees exactly what that user sees in the
 * portal and nothing more.
 */
@Injectable()
export class McpServerFactory {
  constructor(private readonly tools: InsightsToolsService) {}

  build(user: User): McpServer {
    const server = new McpServer(
      { name: "agrisync", title: "AgriSync", version: "0.1.0" },
      {
        instructions:
          `AgriSync insights for ${user.firstName} ${user.lastName} (${user.role.toLowerCase()}). Read-only. Quantities ` +
          "are in each product's unit; money is in LKR. Weather and flood tools take a view: " + VIEW_HELP,
      },
    );

    // Tabs the user turned off for every AI aren't offered at all (and InsightsToolsService refuses them anyway).
    for (const info of INSIGHTS_TOOLS.filter((t) => !isToolBlocked(user, t.name))) {
      server.registerTool(
        info.name,
        {
          title: info.title,
          description: info.description,
          inputSchema: TOOL_INPUTS[info.name],
          annotations: { title: info.title, ...READ_ONLY },
        },
        async (args: unknown) => this.result(await this.tools.run(user, info.name, args ?? {})),
      );
    }

    return server;
  }

  /** Data as JSON text; a service error (e.g. "flood data isn't enabled yet") becomes a tool error the AI can read. */
  private result(outcome: Awaited<ReturnType<InsightsToolsService["run"]>>): CallToolResult {
    if (outcome.ok) return { content: [{ type: "text", text: JSON.stringify(outcome.data) }] };
    return { isError: true, content: [{ type: "text", text: outcome.error }] };
  }
}
