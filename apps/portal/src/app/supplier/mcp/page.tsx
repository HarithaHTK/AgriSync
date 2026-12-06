import type { Metadata } from "next";
import { McpPage } from "@/components/mcp/mcp-page";
import { requireSupplier } from "@/lib/session";

export const metadata: Metadata = { title: "MCP server · AgriSync" };

/** The signed-in supplier's MCP server settings, opened from the avatar menu. */
export default async function SupplierMcpPage() {
  await requireSupplier();
  return <McpPage />;
}
