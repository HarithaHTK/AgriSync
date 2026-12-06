import type { Metadata } from "next";
import { McpPage } from "@/components/mcp/mcp-page";
import { requireBuyer } from "@/lib/session";

export const metadata: Metadata = { title: "MCP server · AgriSync" };

/** The signed-in buyer's MCP server settings, opened from the avatar menu. */
export default async function BuyerMcpPage() {
  await requireBuyer();
  return <McpPage />;
}
