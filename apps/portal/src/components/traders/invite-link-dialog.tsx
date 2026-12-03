"use client";

import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { InputText } from "primereact/inputtext";
import { useState } from "react";
import type { TraderInvite } from "@/lib/types";

/** Shows a trader's invite link with Copy and WhatsApp share. */
export function InviteLinkDialog({ invite, inviterName, onClose }: { invite: TraderInvite; inviterName: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const t = invite.trader;
  const message = `Hi ${t.name}, ${inviterName} invites you to trade with them on AgriSync. Create your account here: ${invite.url}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(invite.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard can be blocked (e.g. no HTTPS); the link is selectable in the field.
    }
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "34rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={`Invite ${t.name} to AgriSync`}
      onHide={onClose}
      footer={<Button type="button" label="Done" onClick={onClose} autoFocus />}
    >
      <div className="flex flex-column gap-3">
        <p className="m-0 line-height-3">
          Share this link with {t.name}. When they create their account (as a buyer, seller or supplier), it&apos;s linked to
          your traders list, and you can trade with them on the market.
        </p>
        <div className="p-inputgroup">
          <InputText value={invite.url} readOnly aria-label="Invite link" onFocus={(e) => e.target.select()} />
          <Button type="button" icon={copied ? "pi pi-check" : "pi pi-copy"} label={copied ? "Copied" : "Copy"} onClick={copy} />
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
            <Button type="button" label="Share on WhatsApp" icon="pi pi-whatsapp" severity="success" outlined size="small" />
          </a>
          {t.email && (
            <a href={`mailto:${t.email}?subject=${encodeURIComponent("Join me on AgriSync")}&body=${encodeURIComponent(message)}`}>
              <Button type="button" label="Email" icon="pi pi-envelope" outlined size="small" />
            </a>
          )}
          {t.phone && (
            <a href={`sms:${t.phone}?body=${encodeURIComponent(message)}`}>
              <Button type="button" label="SMS" icon="pi pi-comment" outlined size="small" />
            </a>
          )}
        </div>
        <small className="text-color-secondary line-height-3">The link works once. You can copy it again from the Traders page until it&apos;s used.</small>
      </div>
    </Dialog>
  );
}
