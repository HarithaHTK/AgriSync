import type { Metadata } from "next";
import { McpPage } from "@/components/mcp/mcp-page";
import { requireSeller } from "@/lib/session";

export const metadata: Metadata = { title: "MCP server · AgriSync" };

/** The signed-in seller's MCP server settings, opened from the avatar menu. */
export default async function SellerMcpPage() {
  await requireSeller();
  return <McpPage />;
}
