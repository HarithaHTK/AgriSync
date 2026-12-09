import type { Metadata } from "next";
import { Message } from "primereact/message";
import { AiSettingsView } from "@/components/admin/ai-settings-view";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireAdmin } from "@/lib/session";
import type { AiSettings } from "@/lib/types";

export const metadata: Metadata = { title: "Manage AI · AgriSync Admin" };

/** System-wide AI switches. The backend enforces them; this page only shows and changes them. */
export default async function ManageAiPage() {
  await requireAdmin();
  const res = await backendFetch("/api/admin/ai-settings");
  const settings: AiSettings | null = res.ok ? await res.json() : null;

  return (
    <>
      <PageHeader title="Manage AI" subtitle="Turn AI features on or off for everyone, all at once or one by one" />
      {settings ? (
        <AiSettingsView initial={settings} />
      ) : (
        <Message severity="error" text={`Could not load the AI settings (HTTP ${res.status}).`} className="w-full justify-content-start" />
      )}
    </>
  );
}
