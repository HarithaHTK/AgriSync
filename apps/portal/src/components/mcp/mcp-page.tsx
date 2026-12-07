import { PageHeader } from "@/components/page-header";
import { backendFetch } from "@/lib/session";
import type { AiDataAccess, McpAccess, McpInfo } from "@/lib/types";
import { McpSettingsView } from "./mcp-settings-view";

async function load<T>(path: string): Promise<T | null> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? ((await res.json()) as T) : null;
}

/** The MCP server page body, shared by the buyer, seller and supplier portals (each checks the role first). */
export async function McpPage() {
  const [info, access, dataAccess] = await Promise.all([
    load<McpInfo>("/api/mcp/info"),
    load<McpAccess>("/api/mcp/tokens"),
    load<AiDataAccess>("/api/mcp/data-access"),
  ]);
  return (
    <>
      <PageHeader title="MCP server" subtitle="Connect your own AI tool to your insights, securely and read-only" />
      <McpSettingsView info={info} initial={access} initialDataAccess={dataAccess} />
    </>
  );
}
