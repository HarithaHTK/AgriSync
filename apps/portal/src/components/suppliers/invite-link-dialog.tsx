"use client";

import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { InputText } from "primereact/inputtext";
import { useState } from "react";
import type { SupplierInvite } from "@/lib/types";

/** Shows a supplier's invite link with Copy and WhatsApp share. */
export function InviteLinkDialog({ invite, buyerName, onClose }: { invite: SupplierInvite; buyerName: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const message = `Hi ${invite.supplier.name}, ${buyerName} invites you to supply them on AgriSync. Create your seller account here: ${invite.url}`;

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
      header={`Invite ${invite.supplier.name} to AgriSync`}
      onHide={onClose}
      footer={<Button type="button" label="Done" onClick={onClose} autoFocus />}
    >
      <div className="flex flex-column gap-3">
        <p className="m-0 line-height-3">
          Share this link with {invite.supplier.name}. When they create a seller account with it, they&apos;re linked to your
          supplier entry, and they can see your demands in the market and send you supply requests.
        </p>
        <div className="p-inputgroup">
          <InputText value={invite.url} readOnly aria-label="Invite link" onFocus={(e) => e.target.select()} />
          <Button type="button" icon={copied ? "pi pi-check" : "pi pi-copy"} label={copied ? "Copied" : "Copy"} onClick={copy} />
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
            <Button type="button" label="Share on WhatsApp" icon="pi pi-whatsapp" severity="success" outlined size="small" />
          </a>
          {invite.supplier.email && (
            <a href={`mailto:${invite.supplier.email}?subject=${encodeURIComponent("Join me on AgriSync")}&body=${encodeURIComponent(message)}`}>
              <Button type="button" label="Email" icon="pi pi-envelope" outlined size="small" />
            </a>
          )}
          {invite.supplier.phone && (
            <a href={`sms:${invite.supplier.phone}?body=${encodeURIComponent(message)}`}>
              <Button type="button" label="SMS" icon="pi pi-comment" outlined size="small" />
            </a>
          )}
        </div>
        <small className="text-color-secondary line-height-3">The link works once. You can copy it again from the Suppliers table until it&apos;s used.</small>
      </div>
    </Dialog>
  );
}
