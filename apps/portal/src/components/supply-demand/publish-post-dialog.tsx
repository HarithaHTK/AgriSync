"use client";

import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { RadioButton } from "primereact/radiobutton";
import { useState } from "react";
import { apiRequest } from "@/lib/api";
import { type Demand, type FeedPost, PERIOD_LABELS, type Supply } from "@/lib/types";
import { formatPeriod } from "../consumption/period-dates";
import { DetailList } from "../detail-list";
import { formatDue, formatQty, remainingOf } from "./demand-utils";

const AUDIENCES = [
  {
    value: "SELLERS",
    label: "Sellers only",
    hint: "Recommended. Sellers take on your demand and source it from smaller suppliers.",
  },
  {
    value: "ALL",
    label: "Sellers and suppliers",
    hint: "Large suppliers who can cover it can also offer to supply you directly.",
  },
] as const;

/** Confirms publishing a demand to the AgriSync feed, choosing who sees it and showing what they'll see. */
export function PublishPostDialog({
  demand,
  supplies,
  buyerName,
  onClose,
  onPublished,
}: {
  demand: Demand;
  /** The demand's supplies; only agreed and supplied ones count as taken on the feed. */
  supplies: Supply[];
  buyerName: string;
  onClose: () => void;
  onPublished: (post: FeedPost) => void;
}) {
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [audience, setAudience] = useState<(typeof AUDIENCES)[number]["value"]>("SELLERS");
  const qty = (n: number) => `${formatQty(n)} ${demand.unit}`;
  const needed = remainingOf(demand.quantity, demand.supplied + demand.agreed);
  const taken = (portionId: string) =>
    supplies.filter((s) => s.portionId === portionId && (s.status === "AGREED" || s.status === "SUPPLIED")).reduce((n, s) => n + s.quantity, 0);

  async function publish() {
    setBusy(true);
    setErrors([]);
    const result = await apiRequest<FeedPost>("POST", "/api/feed", { demandId: demand.id, audience });
    setBusy(false);
    if (result.ok) onPublished(result.data);
    else setErrors(result.errors);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "34rem" }}
      breakpoints={{ "640px": "95vw" }}
      header="Publish to the AgriSync feed?"
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="button" icon="pi pi-megaphone" label={busy ? "Publishing…" : "Publish post"} onClick={publish} loading={busy} autoFocus />
        </div>
      }
    >
      <div className="flex flex-column gap-3">
        {errors.map((m) => (
          <small key={m} className="app-error-text">
            {m}
          </small>
        ))}
        <fieldset className="border-none p-0 m-0 flex flex-column gap-2">
          <legend className="mb-2 font-medium">Who can see it</legend>
          {AUDIENCES.map((a) => (
            <label
              key={a.value}
              htmlFor={`audience-${a.value}`}
              className={`flex align-items-start gap-2 p-3 border-1 border-round surface-border cursor-pointer ${audience === a.value ? "border-primary" : ""}`}
            >
              <RadioButton inputId={`audience-${a.value}`} value={a.value} checked={audience === a.value} onChange={(e) => setAudience(e.value)} />
              <span className="flex flex-column gap-1">
                <strong>{a.label}</strong>
                <small className="text-color-secondary line-height-3">{a.hint}</small>
              </span>
            </label>
          ))}
        </fieldset>
        <p className="m-0 line-height-3">{audience === "ALL" ? "Every seller and supplier" : "Every seller"} on AgriSync will see this post:</p>
        <DetailList
          items={[
            { label: "Product", value: demand.category ? `${demand.product} (${demand.category})` : demand.product },
            { label: PERIOD_LABELS[demand.period], value: formatPeriod(demand) },
            { label: "Still needed", value: `${qty(needed)} of ${qty(demand.quantity)}` },
            ...(demand.fulfillment === "PORTIONS"
              ? [{ label: "Portions", value: demand.portions.map((p) => `${formatDue(p.dueDate)}: ${qty(remainingOf(p.quantity, taken(p.id)))}`).join(" · ") }]
              : []),
            ...(demand.notes ? [{ label: "Notes", value: demand.notes }] : []),
            { label: "Posted by", value: buyerName },
          ]}
        />
        <p className="m-0 line-height-3 text-color-secondary">
          Pending supplies still count as needed. The post follows this demand: when you change the quantity or a supply is agreed or
          delivered, they see the new figures and a history of the change. Once suppliers have agreed to the whole quantity the post
          shows as fulfilled and closed, but stays visible. You can remove it from the feed at any time. Your email isn&apos;t shown.
        </p>
      </div>
    </Dialog>
  );
}
