"use client";

import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { InputSwitch } from "primereact/inputswitch";
import { Message } from "primereact/message";
import { Toast } from "primereact/toast";
import { useRef, useState } from "react";
import { SectionCard } from "@/components/section-card";
import { apiRequest } from "@/lib/api";
import type { AiSettings } from "@/lib/types";
import { AiStateTag } from "./admin-dashboard";

type Switch = "mcpEnabled" | "briefsEnabled" | "chatEnabled" | "assistantEnabled";

/** Each feature: its switch, what users see, and what turning it off does. */
const FEATURES: {
  key: "assistant" | "chat" | "briefs" | "mcp";
  flag: Switch;
  label: string;
  icon: string;
  gemini: boolean;
  what: string;
  whenOff: string;
}[] = [
  {
    key: "assistant",
    flag: "assistantEnabled",
    label: "AI assistant",
    icon: "pi pi-comment",
    gemini: true,
    what: "The floating assistant on every page, in the portal and the app, and the greeting after sign-in.",
    whenOff: "The assistant button disappears.",
  },
  {
    key: "chat",
    flag: "chatEnabled",
    label: "AI chat",
    icon: "pi pi-comments",
    gemini: true,
    what: "The AI chat page, where people keep up to 5 saved conversations with the assistant.",
    whenOff: "The page says AI chat is off. Saved chats are kept and come back when it's on again.",
  },
  {
    key: "briefs",
    flag: "briefsEnabled",
    label: "AI briefs",
    icon: "pi pi-file-edit",
    gemini: true,
    what: "Short AI summaries on the dashboard, Market, Insights and Selling pages.",
    whenOff: "Briefs are hidden for everyone, whatever each user chose for themselves.",
  },
  {
    key: "mcp",
    flag: "mcpEnabled",
    label: "MCP server",
    icon: "pi pi-server",
    gemini: false,
    what: "Lets buyers, sellers and suppliers connect their own AI tools (Claude, ChatGPT, …) to their insights.",
    whenOff: "Connected tools stop working and no new tokens can be made. Existing tokens are paused, not revoked.",
  },
];

export function AiSettingsView({ initial }: { initial: AiSettings }) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [settings, setSettings] = useState(initial);
  const [saving, setSaving] = useState<string | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);
  const { effective } = settings;

  async function save(change: Partial<Pick<AiSettings, "aiEnabled" | Switch>>, done: string) {
    const key = Object.keys(change)[0];
    setSaving(key);
    const result = await apiRequest<AiSettings>("PATCH", "/api/admin/ai-settings", change);
    setSaving(null);
    if (result.ok) {
      setSettings(result.data);
      toast.current?.show({ severity: "success", summary: "Saved", detail: done, life: 3000 });
      router.refresh();
    } else {
      toast.current?.show({ severity: "error", summary: "Couldn't save", detail: result.errors.join(" "), life: 6000 });
    }
  }

  const onCount = FEATURES.filter((f) => effective[f.key]).length;

  return (
    <div className="flex flex-column gap-4">
      <Toast ref={toast} />

      {!effective.configured && (
        <Message
          severity="warn"
          className="w-full justify-content-start"
          text="Gemini isn't configured on this server, so the AI assistant, AI chat and briefs can't run whatever these switches say. See README → AI assistant. The MCP server doesn't need it."
        />
      )}

      <SectionCard title="AI for everyone">
        <div className="flex align-items-center justify-content-between gap-3 flex-wrap">
          <div className="flex flex-column gap-1">
            <span className="text-lg font-semibold">{settings.aiEnabled ? "AI features are on" : "All AI features are off"}</span>
            <span className="text-color-secondary line-height-3">
              {settings.aiEnabled
                ? `${onCount} of ${FEATURES.length} features are working. Turn this off to stop every AI feature at once.`
                : "Nobody can use any AI feature. Each feature keeps its own setting for when you turn AI back on."}
            </span>
          </div>
          <InputSwitch
            checked={settings.aiEnabled}
            disabled={saving !== null}
            aria-label="AI features for everyone"
            onChange={(e) => (e.value ? save({ aiEnabled: true }, "AI features are on again.") : setConfirmOff(true))}
          />
        </div>
      </SectionCard>

      <SectionCard title="Features" flush>
        <ul className="list-none m-0 p-0">
          {FEATURES.map((f) => {
            const on = settings[f.flag];
            return (
              <li
                key={f.key}
                className={`flex align-items-start justify-content-between gap-3 px-4 py-3 border-bottom-1 surface-border ${settings.aiEnabled ? "" : "opacity-60"}`}
              >
                <div className="flex gap-3 min-w-0">
                  <i className={`${f.icon} text-xl mt-1`} aria-hidden />
                  <div className="flex flex-column gap-1 min-w-0">
                    <span className="flex align-items-center gap-2 flex-wrap">
                      <span className="font-semibold">{f.label}</span>
                      <AiStateTag effective={effective} feature={f.key} gemini={f.gemini} />
                    </span>
                    <span className="line-height-3">{f.what}</span>
                    <small className="text-color-secondary line-height-3">When off: {f.whenOff}</small>
                  </div>
                </div>
                <InputSwitch
                  checked={on}
                  disabled={!settings.aiEnabled || saving !== null}
                  aria-label={f.label}
                  tooltip={settings.aiEnabled ? undefined : "Turn on AI for everyone first"}
                  tooltipOptions={{ position: "left", showOnDisabled: true }}
                  onChange={(e) => save({ [f.flag]: !!e.value }, `${f.label} turned ${e.value ? "on" : "off"}.`)}
                />
              </li>
            );
          })}
        </ul>
      </SectionCard>

      <small className="text-color-secondary">
        {settings.updatedAt
          ? `Last changed by ${settings.updatedBy ?? "a deleted account"} on ${new Date(settings.updatedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}.`
          : "Never changed: everything is on by default."}{" "}
        These switches apply to everyone, above each user&apos;s own AI settings.
      </small>

      {confirmOff && (
        <Dialog
          visible
          modal
          draggable={false}
          style={{ width: "30rem" }}
          breakpoints={{ "640px": "95vw" }}
          header="Turn off all AI?"
          onHide={() => setConfirmOff(false)}
          footer={
            <div className="flex justify-content-end gap-2">
              <Button type="button" label="Cancel" severity="secondary" outlined onClick={() => setConfirmOff(false)} autoFocus />
              <Button
                type="button"
                label="Turn off all AI"
                icon="pi pi-power-off"
                severity="danger"
                onClick={() => {
                  setConfirmOff(false);
                  void save({ aiEnabled: false }, "All AI features are off.");
                }}
              />
            </div>
          }
        >
          <p className="m-0 line-height-3">
            The AI assistant, AI chat, briefs and the MCP server stop for everyone straight away, in the portal and the app.
            Saved chats and MCP tokens are kept, and everything comes back when you turn AI on again.
          </p>
        </Dialog>
      )}
    </div>
  );
}
