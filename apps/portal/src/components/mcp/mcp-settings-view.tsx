"use client";

import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputText } from "primereact/inputtext";
import { Message } from "primereact/message";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import type { AiDataAccess, CreatedMcpToken, McpAccess, McpConnection, McpInfo, McpToken } from "@/lib/types";
import { AiDataAccessCard } from "./ai-data-access-card";
import { ConfirmDeleteDialog } from "../confirm-delete-dialog";
import { FormErrors } from "../form-errors";
import { SectionCard } from "../section-card";

const TOKEN_PLACEHOLDER = "<your-token>";

const EXPIRY_OPTIONS = [
  { label: "30 days", value: 30 },
  { label: "90 days", value: 90 },
  { label: "1 year", value: 365 },
  { label: "Never", value: null },
];

const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";
const formatWhen = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "Never";

/** How to add the server in each AI tool. `token` is a real token right after creating one, else a placeholder. */
function setupGuides(url: string, token: string) {
  const json = (key: string, extra: Record<string, unknown> = {}) =>
    JSON.stringify({ [key]: { agrisync: { ...extra, url, headers: { Authorization: `Bearer ${token}` } } } }, null, 2);
  return [
    {
      label: "Claude Code",
      steps: ["Run this in a terminal:"],
      code: `claude mcp add --transport http agrisync ${url} \\\n  --header "Authorization: Bearer ${token}"`,
      oauthNote: "Or leave out --header and run /mcp in Claude Code to sign in with your AgriSync account instead.",
    },
    {
      label: "Claude Desktop / claude.ai",
      steps: [
        "Open Settings → Connectors → Add custom connector.",
        "Name it AgriSync and paste the server URL below.",
        "Click Connect, sign in to AgriSync if asked, and choose Allow.",
      ],
      code: url,
      oauthNote: "No token needed: Claude signs in with OAuth. You'll see it under Connected apps below.",
    },
    {
      label: "Cursor",
      steps: ["Add this to ~/.cursor/mcp.json (or .cursor/mcp.json in a project):"],
      code: json("mcpServers"),
      oauthNote: "Or leave out headers: Cursor will ask you to sign in with your AgriSync account.",
    },
    {
      label: "VS Code",
      steps: ["Add this to .vscode/mcp.json, or run “MCP: Add Server” → HTTP and paste the URL:"],
      code: json("servers", { type: "http" }),
      oauthNote: "Or leave out headers: VS Code will ask you to sign in with your AgriSync account.",
    },
    {
      label: "ChatGPT / other",
      steps: [
        "In ChatGPT: Settings → Connectors → Create (developer mode), with OAuth authentication.",
        "Other tools: use the server URL with OAuth, or send the header Authorization: Bearer <token>.",
      ],
      code: url,
      oauthNote: "Tools that support OAuth find the sign-in page on their own from the server URL.",
    },
  ];
}

/**
 * Avatar menu → MCP server: connect your own AI tool (Claude, Cursor, VS Code, ChatGPT…) to your insights. Shows the
 * server URL and setup for each tool, personal tokens (create, shown once; revoke), OAuth-connected apps (disconnect),
 * the read-only tools the AI gets, and AI data access: which tabs any AI may read (the account-wide switches).
 */
export function McpSettingsView({
  info,
  initial,
  initialDataAccess,
}: {
  info: McpInfo | null;
  initial: McpAccess | null;
  initialDataAccess: AiDataAccess | null;
}) {
  const [access, setAccess] = useState<McpAccess>(initial ?? { tokens: [], connections: [] });
  const [dataAccess, setDataAccess] = useState<AiDataAccess | null>(initialDataAccess);
  // Tools of tabs turned off for every AI: shown as off in "What your AI tool can see".
  const offTools = new Set((dataAccess?.sources ?? []).filter((s) => !s.enabled).flatMap((s) => s.tools));
  const [loadError, setLoadError] = useState(!info || !initial);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<CreatedMcpToken | null>(null);
  const [revoking, setRevoking] = useState<McpToken | null>(null);
  const [disconnecting, setDisconnecting] = useState<McpConnection | null>(null);
  const [guide, setGuide] = useState(0);
  const toast = useRef<Toast>(null);
  // An admin can turn the MCP server off for everyone (Manage AI); tokens are paused, not revoked.
  const [mcpOff, setMcpOff] = useState(false);
  useEffect(() => {
    apiRequest<{ mcp?: boolean }>("GET", "/api/assistant/status").then((r) => setMcpOff(r.ok && r.data.mcp === false));
  }, []);

  const notify = (detail: string) => toast.current?.show({ severity: "success", summary: "Done", detail, life: 3000 });
  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      notify(`${what} copied.`);
    } catch {
      toast.current?.show({ severity: "warn", summary: "Couldn't copy", detail: "Select the text and copy it yourself.", life: 4000 });
    }
  }
  async function reload() {
    const res = await apiRequest<McpAccess>("GET", "/api/mcp/tokens");
    if (res.ok) {
      setAccess(res.data);
      setLoadError(false);
    } else setLoadError(true);
  }

  if (!info) {
    return <Message severity="error" className="w-full justify-content-start" text="The MCP server settings couldn't be loaded. Refresh to try again." />;
  }
  const guides = setupGuides(info.url, TOKEN_PLACEHOLDER);

  return (
    <div className="grid">
      <Toast ref={toast} />
      {mcpOff && (
        <div className="col-12">
          <Message
            severity="warn"
            className="w-full justify-content-start"
            text="An administrator has turned the MCP server off. Connected AI tools won't work and new tokens can't be made until it's back on. Your tokens are kept."
          />
        </div>
      )}
      {loadError && (
        <div className="col-12">
          <Message severity="warn" className="w-full justify-content-start" text="Your tokens couldn't be loaded. Refresh to try again." />
        </div>
      )}

      <div className="col-12 lg:col-7 flex flex-column gap-3">
        <SectionCard title="Server URL">
          <div className="flex flex-column gap-3">
            <p className="m-0 line-height-3 text-color-secondary">
              Connect an AI tool you already use to your AgriSync insights over the Model Context Protocol (MCP), then ask
              it things like “what's short on the market this week?” or “will it rain at my farm on Friday?”. It can
              only <strong>read</strong> what you see on your Insights pages.
            </p>
            <div className="flex gap-2">
              <InputText value={info.url} readOnly className="flex-1 font-mono" aria-label="MCP server URL" onFocus={(e) => e.target.select()} />
              <Button type="button" icon="pi pi-copy" label="Copy" outlined onClick={() => copy(info.url, "Server URL")} />
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Connect your AI tool">
          <TabView activeIndex={guide} onTabChange={(e) => setGuide(e.index)} className="app-tabs" scrollable>
            {guides.map((g) => (
              <TabPanel key={g.label} header={g.label}>
                <GuideBody guide={g} onCopy={(text) => copy(text, "Setup")} />
              </TabPanel>
            ))}
          </TabView>
        </SectionCard>

        <SectionCard
          title="Personal tokens"
          flush
          actions={<Button type="button" icon="pi pi-plus" label="New token" size="small" disabled={mcpOff} onClick={() => setCreating(true)} />}
        >
          <DataTable
            value={access.tokens}
            dataKey="id"
            size="small"
            className="app-table"
            emptyMessage="No tokens yet. Create one for tools that don't sign in with OAuth, like Claude Code with --header."
          >
            <Column
              header="Name"
              body={(t: McpToken) => (
                <div className="flex flex-column">
                  <span className="font-medium">{t.name}</span>
                  <small className="text-color-secondary font-mono">{t.prefix}…</small>
                </div>
              )}
            />
            <Column header="Last used" body={(t: McpToken) => formatWhen(t.lastUsedAt)} />
            <Column
              header="Expires"
              body={(t: McpToken) => (t.expired ? <Tag severity="danger" value="Expired" /> : t.expiresAt ? formatDate(t.expiresAt) : "Never")}
            />
            <Column
              header=""
              style={{ width: "1%" }}
              body={(t: McpToken) => (
                <Button
                  type="button"
                  icon="pi pi-ban"
                  label="Revoke"
                  size="small"
                  severity="danger"
                  text
                  onClick={() => setRevoking(t)}
                  aria-label={`Revoke ${t.name}`}
                />
              )}
            />
          </DataTable>
        </SectionCard>

        <SectionCard title="Connected apps" flush>
          <DataTable
            value={access.connections}
            dataKey="clientId"
            size="small"
            className="app-table"
            emptyMessage="No apps connected with OAuth yet."
          >
            <Column
              header="App"
              body={(c: McpConnection) => (
                <div className="flex flex-column">
                  <span className="font-medium">{c.name}</span>
                  <small className="text-color-secondary">{c.redirectHosts.join(", ")}</small>
                </div>
              )}
            />
            <Column header="Connected" body={(c: McpConnection) => formatDate(c.connectedAt)} />
            <Column header="Last used" body={(c: McpConnection) => formatWhen(c.lastUsedAt)} />
            <Column
              header=""
              style={{ width: "1%" }}
              body={(c: McpConnection) => (
                <Button
                  type="button"
                  icon="pi pi-sign-out"
                  label="Disconnect"
                  size="small"
                  severity="danger"
                  text
                  onClick={() => setDisconnecting(c)}
                  aria-label={`Disconnect ${c.name}`}
                />
              )}
            />
          </DataTable>
        </SectionCard>
      </div>

      <div className="col-12 lg:col-5 flex flex-column gap-3">
        {dataAccess ? (
          <AiDataAccessCard access={dataAccess} onChange={setDataAccess} />
        ) : (
          <Message severity="warn" className="w-full justify-content-start" text="AI data access couldn't be loaded. Refresh to try again." />
        )}

        <SectionCard title="What your AI tool can see">
          <div className="flex flex-column gap-3">
            <Message
              severity="info"
              className="w-full justify-content-start"
              text="Read-only. It sees only your own insights and can't change anything in AgriSync."
            />
            <ul className="list-none m-0 p-0 flex flex-column gap-3">
              {info.tools.map((t) => (
                <li key={t.name} className={`flex flex-column gap-1 ${offTools.has(t.name) ? "mcp-tool-off" : ""}`}>
                  <div className="flex align-items-center gap-2 flex-wrap">
                    <span className="font-medium">{t.title}</span>
                    <Tag value={t.tab} severity="secondary" />
                    {offTools.has(t.name) && <Tag value="Off" severity="warning" icon="pi pi-lock" />}
                  </div>
                  <small className="text-color-secondary line-height-3">{t.description}</small>
                  <small className="text-color-secondary font-mono">{t.name}</small>
                </li>
              ))}
            </ul>
          </div>
        </SectionCard>

        <SectionCard title="Keeping it secure">
          <ul className="m-0 pl-3 flex flex-column gap-2 line-height-3 text-color-secondary">
            <li>Treat a token like a password: anyone who has it can read your insights. It's shown only once.</li>
            <li>Give each tool its own token, so you can revoke one without breaking the others.</li>
            <li>OAuth apps get short-lived tokens that renew automatically until you disconnect them.</li>
            <li>Revoking a token or disconnecting an app takes effect immediately.</li>
          </ul>
        </SectionCard>
      </div>

      {creating && (
        <CreateTokenDialog
          onClose={() => setCreating(false)}
          onCreated={(t) => {
            setCreating(false);
            setCreated(t);
            void reload();
          }}
        />
      )}
      {created && <CreatedTokenDialog token={created} url={info.url} onCopy={copy} onClose={() => setCreated(null)} />}
      {revoking && (
        <ConfirmDeleteDialog
          header="Revoke token"
          confirmLabel="Yes, revoke"
          endpoint={`/api/mcp/tokens/${revoking.id}`}
          summary={[
            { label: "Name", value: revoking.name },
            { label: "Token", value: `${revoking.prefix}…` },
          ]}
          note="AI tools using this token stop working immediately."
          onClose={() => setRevoking(null)}
          onDeleted={() => {
            setRevoking(null);
            notify("Token revoked.");
            void reload();
          }}
        >
          Revoke <strong>{revoking.name}</strong>?
        </ConfirmDeleteDialog>
      )}
      {disconnecting && (
        <ConfirmDeleteDialog
          header="Disconnect app"
          confirmLabel="Yes, disconnect"
          endpoint={`/api/mcp/connections/${disconnecting.clientId}`}
          summary={[{ label: "App", value: disconnecting.name }]}
          note="The app loses access immediately. You can connect it again later."
          onClose={() => setDisconnecting(null)}
          onDeleted={() => {
            setDisconnecting(null);
            notify("App disconnected.");
            void reload();
          }}
        >
          Disconnect <strong>{disconnecting.name}</strong> from your AgriSync insights?
        </ConfirmDeleteDialog>
      )}
    </div>
  );
}

function GuideBody({ guide, onCopy }: { guide: ReturnType<typeof setupGuides>[number]; onCopy: (text: string) => void }) {
  return (
    <div className="flex flex-column gap-3">
      {guide.steps.length > 1 ? (
        <ol className="m-0 pl-4 flex flex-column gap-1 line-height-3">
          {guide.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      ) : (
        <p className="m-0 line-height-3">{guide.steps[0]}</p>
      )}
      <CodeBlock code={guide.code} onCopy={onCopy} />
      <small className="text-color-secondary line-height-3">{guide.oauthNote}</small>
    </div>
  );
}

function CodeBlock({ code, onCopy }: { code: string; onCopy: (text: string) => void }) {
  return (
    <div className="relative">
      <pre className="m-0 p-3 pr-6 border-round surface-ground overflow-auto font-mono text-sm line-height-3" style={{ whiteSpace: "pre" }}>
        {code}
      </pre>
      <Button
        type="button"
        icon="pi pi-copy"
        rounded
        text
        size="small"
        className="absolute"
        style={{ top: ".25rem", right: ".25rem" }}
        onClick={() => onCopy(code)}
        aria-label="Copy"
      />
    </div>
  );
}

function CreateTokenDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (t: CreatedMcpToken) => void }) {
  const [name, setName] = useState("");
  const [expiresInDays, setExpiresInDays] = useState<number | null>(90);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors([]);
    const res = await apiRequest<CreatedMcpToken>("POST", "/api/mcp/tokens", { name, expiresInDays });
    setBusy(false);
    if (res.ok) onCreated(res.data);
    else setErrors(res.errors);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      header="New personal token"
      style={{ width: "30rem" }}
      breakpoints={{ "640px": "95vw" }}
      onHide={() => !busy && onClose()}
    >
      <form className="flex flex-column gap-4" onSubmit={onSubmit}>
        <FormErrors errors={errors} />
        <div className="flex flex-column gap-2">
          <label htmlFor="mcp-token-name" className="font-medium">Name</label>
          <InputText
            id="mcp-token-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Claude Code on my laptop"
            maxLength={60}
            required
            autoFocus
          />
          <small className="text-color-secondary">So you know which tool uses it.</small>
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="mcp-token-expiry" className="font-medium">Expires after</label>
          <Dropdown inputId="mcp-token-expiry" value={expiresInDays} options={EXPIRY_OPTIONS} onChange={(e) => setExpiresInDays(e.value)} />
        </div>
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="submit" label={busy ? "Creating…" : "Create token"} icon="pi pi-key" loading={busy} disabled={!name.trim()} />
        </div>
      </form>
    </Dialog>
  );
}

function CreatedTokenDialog({
  token,
  url,
  onCopy,
  onClose,
}: {
  token: CreatedMcpToken;
  url: string;
  onCopy: (text: string, what: string) => void;
  onClose: () => void;
}) {
  const claudeCode = setupGuides(url, token.token)[0].code;
  return (
    <Dialog
      visible
      modal
      draggable={false}
      header="Copy your token"
      style={{ width: "36rem" }}
      breakpoints={{ "640px": "95vw" }}
      onHide={onClose}
      footer={<Button type="button" label="Done" onClick={onClose} />}
    >
      <div className="flex flex-column gap-3">
        <Message
          severity="warn"
          className="w-full justify-content-start"
          text="This is the only time the token is shown. Copy it now and keep it somewhere safe."
        />
        <div className="flex gap-2">
          <InputText value={token.token} readOnly className="flex-1 font-mono" aria-label="Token" onFocus={(e) => e.target.select()} />
          <Button type="button" icon="pi pi-copy" label="Copy" onClick={() => onCopy(token.token, "Token")} />
        </div>
        <p className="m-0 line-height-3">For Claude Code, run:</p>
        <CodeBlock code={claudeCode} onCopy={(text) => onCopy(text, "Command")} />
      </div>
    </Dialog>
  );
}
