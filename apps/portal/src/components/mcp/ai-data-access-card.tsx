"use client";

import { InputSwitch } from "primereact/inputswitch";
import { useState } from "react";
import { apiRequest } from "@/lib/api";
import type { AiDataAccess } from "@/lib/types";
import { FormErrors } from "../form-errors";
import { SectionCard } from "../section-card";

/**
 * MCP server page → AI data access: the account-wide switches. A tab turned off here can't be read by any AI (tools
 * connected over MCP, the assistant, AI chat and AI briefs), even where a chat's own settings allow it. Each switch
 * saves at once and flips back if saving fails.
 */
export function AiDataAccessCard({ access, onChange }: { access: AiDataAccess; onChange: (next: AiDataAccess) => void }) {
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const off = access.sources.filter((s) => !s.enabled).map((s) => s.key);

  async function save(disabled: string[]) {
    const before = access;
    onChange({ sources: access.sources.map((s) => ({ ...s, enabled: !disabled.includes(s.key) })) });
    setSaving(true);
    setErrors([]);
    const res = await apiRequest<AiDataAccess>("PUT", "/api/mcp/data-access", { disabledSources: disabled });
    setSaving(false);
    if (res.ok) onChange(res.data);
    else {
      onChange(before);
      setErrors(res.errors);
    }
  }

  return (
    <SectionCard title="AI data access">
      <div className="flex flex-column gap-3">
        <p className="m-0 line-height-3 text-color-secondary">
          Choose which of your data <strong>any AI</strong> may read: AI tools connected here, the assistant, AI chat and
          AI briefs. A tab turned off here stays off everywhere, even if a chat allows it, until you turn it back on.
        </p>
        <div className="flex gap-3">
          <button type="button" className="chat-settings-link" disabled={saving || off.length === 0} onClick={() => void save([])}>
            Turn all on
          </button>
          <button
            type="button"
            className="chat-settings-link"
            disabled={saving || off.length === access.sources.length}
            onClick={() => void save(access.sources.map((s) => s.key))}
          >
            Turn all off
          </button>
        </div>
        <FormErrors errors={errors} />
        <ul className="list-none m-0 p-0 flex flex-column">
          {access.sources.map((s) => {
            const id = `ai-access-${s.key}`;
            return (
              <li key={s.key} className="chat-source flex align-items-start gap-3">
                <label htmlFor={id} className="flex-1 min-w-0 cursor-pointer">
                  <span className="block font-medium">{s.label}</span>
                  <small className="block text-color-secondary line-height-3">{s.description}</small>
                </label>
                <InputSwitch
                  inputId={id}
                  checked={s.enabled}
                  disabled={saving}
                  onChange={(e) => void save(e.value ? off.filter((k) => k !== s.key) : [...off, s.key])}
                />
              </li>
            );
          })}
        </ul>
      </div>
    </SectionCard>
  );
}
