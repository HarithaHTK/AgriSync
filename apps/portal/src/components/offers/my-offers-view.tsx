"use client";

import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dialog } from "primereact/dialog";
import { InputTextarea } from "primereact/inputtextarea";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { formatLkr, type OfferRequest, type ProduceOffer } from "@/lib/types";
import { AudienceDialog, audienceLabel, capitalize, PRODUCE_HINTS } from "../market/audience-picker";
import { ConfirmDeleteDialog } from "../confirm-delete-dialog";
import { FormErrors } from "../form-errors";
import { SectionCard } from "../section-card";
import { formatDue } from "../supply-demand/demand-utils";
import { AddOfferToMarketDialog } from "./add-offer-to-market-dialog";
import { OfferDialog } from "./offer-dialog";
import {
  availabilityText,
  offerState,
  PLAN_RISK_TAG,
  qtyOf,
  REQUEST_STATUS_ICONS,
  REQUEST_STATUS_LABELS,
  REQUEST_STATUS_SEVERITY,
  requestTotal,
} from "./offer-utils";

/** Pending first (they need a decision), then newest. */
const byPriority = (a: OfferRequest, b: OfferRequest) =>
  Number(b.status === "PENDING") - Number(a.status === "PENDING") || b.createdAt.localeCompare(a.createdAt);
const fullName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`;

/**
 * A seller's or supplier's own produce offers: publish, edit, close or reopen them, and decide on the requests
 * buyers (and sellers, for suppliers) send. Accepting a buyer's request becomes an order in `ordersHref`.
 */
export function MyOffersView({
  offers,
  viewer,
  ordersHref,
  posterName,
  title = "My stocks",
}: {
  offers: ProduceOffer[];
  viewer: "BUYER" | "SELLER" | "SUPPLIER";
  ordersHref: string;
  /** The viewer's name, shown as "Posted by" in the add-to-market preview. */
  posterName: string;
  /** Card title; buyers show it as the "Produce for sale" tab of My stocks. */
  title?: string;
}) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [editing, setEditing] = useState<ProduceOffer | "new" | null>(null);
  const [deleting, setDeleting] = useState<ProduceOffer | null>(null);
  const [market, setMarket] = useState<{ kind: "add" | "audience" | "remove"; offer: ProduceOffer } | null>(null);
  const pending = offers.reduce((n, o) => n + o.pendingRequests, 0);

  const done = (detail: string) => {
    toast.current?.show({ severity: "success", summary: "Done", detail, life: 5000 });
    router.refresh();
  };

  return (
    <>
      <Toast ref={toast} />
      <SectionCard
        title={
          <span>
            {title} {pending > 0 && <Tag value={`${pending} request${pending === 1 ? "" : "s"} awaiting you`} severity="warning" rounded className="ml-2" />}
          </span>
        }
        actions={<Button label="Add produce" icon="pi pi-plus" size="small" onClick={() => setEditing("new")} />}
        flush
      >
        <p className="text-color-secondary m-0 px-4 pt-3 line-height-3">
          {viewer === "SUPPLIER"
            ? "Produce you've grown or made and want to sell. "
            : viewer === "BUYER"
              ? "Extra stock you have and want to sell, so it doesn't go to waste. "
              : "Stock you have but no buyer for yet. "}
          New items are saved here first; once you add one to the market, the buyers, sellers and suppliers you choose see it
          and request part of it. You accept or reject each request: accepting a buyer&apos;s adds it to their supplies and gives
          you an order to fill, and accepting a seller&apos;s or supplier&apos;s adds you to their order. An offer closes when nothing is left.
        </p>
        <div className="flex flex-column gap-3 p-4">
          {offers.length ? (
            offers.map((o) => (
              <OfferCard
                key={o.id}
                offer={o}
                ordersHref={ordersHref}
                onEdit={() => setEditing(o)}
                onDelete={() => setDeleting(o)}
                onMarket={(kind) => setMarket({ kind, offer: o })}
                onChanged={done}
              />
            ))
          ) : (
            <p className="text-color-secondary m-0 py-4 text-center">You haven&apos;t added any produce yet.</p>
          )}
        </div>
      </SectionCard>

      {editing && (
        <OfferDialog
          offer={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={(o) => {
            const isNew = editing === "new";
            setEditing(null);
            done(isNew ? `Saved ${o.product} to My stocks. Add it to the market when you're ready.` : `Saved ${o.product}.`);
          }}
        />
      )}
      {market?.kind === "add" && (
        <AddOfferToMarketDialog
          offer={market.offer}
          posterName={posterName}
          onClose={() => setMarket(null)}
          onAdded={(o) => {
            setMarket(null);
            done(`${o.product} is now on the market. ${capitalize(audienceLabel(o.visibleTo))} can see it.`);
          }}
        />
      )}
      {market?.kind === "audience" && (
        <AudienceDialog
          title={`Who sees ${market.offer.product}?`}
          initial={market.offer.visibleTo}
          hints={PRODUCE_HINTS}
          droppable={["BUYER", "SELLER", "SUPPLIER"]}
          onSave={(visibleTo) => apiRequest<ProduceOffer>("PATCH", `/api/offers/${market.offer.id}`, { visibleTo })}
          onClose={() => setMarket(null)}
          onSaved={(visibleTo, dropped) => {
            const name = market.offer.product;
            setMarket(null);
            done(
              `${capitalize(audienceLabel(visibleTo))} can now see ${name}.` +
                (dropped.length ? ` Pending requests from ${audienceLabel(dropped)} on it were cancelled.` : ""),
            );
          }}
        />
      )}
      {market?.kind === "remove" && (
        <ConfirmDeleteDialog
          header="Remove this produce from the market?"
          confirmLabel="Yes, remove"
          endpoint={`/api/offers/${market.offer.id}/market`}
          summary={[
            { label: "Product", value: market.offer.product },
            { label: "Available", value: qtyOf(market.offer.unit)(market.offer.available) },
            { label: "Market status", value: offerState(market.offer, true).label },
          ]}
          note="Nobody will see it on the market any more, and pending requests on it are cancelled. It stays in My stocks with its accepted deals, and you can add it to the market again later."
          onClose={() => setMarket(null)}
          onDeleted={() => {
            const name = market.offer.product;
            setMarket(null);
            done(`Removed ${name} from the market. It's still in My stocks.`);
          }}
        >
          You&apos;re about to take this produce off the market:
        </ConfirmDeleteDialog>
      )}
      {deleting && (
        <ConfirmDeleteDialog
          header="Delete this offer?"
          endpoint={`/api/offers/${deleting.id}`}
          summary={[
            { label: "Product", value: deleting.product },
            { label: "Quantity", value: qtyOf(deleting.unit)(deleting.quantity) },
          ]}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            const name = deleting.product;
            setDeleting(null);
            done(`Deleted the ${name} offer.`);
          }}
        >
          It leaves the produce market and any pending requests on it are cancelled.
          {deleting.fromLot && ` Its ${qtyOf(deleting.unit)(deleting.available)} goes back into ${deleting.fromLot.code}.`}
        </ConfirmDeleteDialog>
      )}
    </>
  );
}

function OfferCard({
  offer: o,
  ordersHref,
  onEdit,
  onDelete,
  onMarket,
  onChanged,
}: {
  offer: ProduceOffer;
  ordersHref: string;
  onEdit: () => void;
  onDelete: () => void;
  onMarket: (kind: "add" | "audience" | "remove") => void;
  onChanged: (message: string) => void;
}) {
  const [rejecting, setRejecting] = useState<OfferRequest | null>(null);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [takingBack, setTakingBack] = useState(false);
  const qty = qtyOf(o.unit);
  const state = offerState(o, true);
  const takenPct = o.quantity ? Math.min(100, (o.taken / o.quantity) * 100) : 0;
  const rows = [...o.requests].sort(byPriority);
  const hasAccepted = o.requests.some((r) => r.status === "ACCEPTED");

  async function run(key: string, fn: () => Promise<{ ok: true } | { ok: false; errors: string[] }>, message: string) {
    setBusy(key);
    setErrors([]);
    const result = await fn();
    setBusy(null);
    if (!result.ok) return setErrors(result.errors);
    onChanged(message);
  }

  const setStatus = (status: "OPEN" | "CLOSED") =>
    run(status, () => apiRequest("PATCH", `/api/offers/${o.id}`, { status }), status === "CLOSED" ? `Closed ${o.product}.` : `${o.product} is open again.`);

  const accept = (r: OfferRequest) =>
    run(
      r.id,
      () => apiRequest("POST", `/api/offer-requests/${r.id}/accept`),
      r.purpose === "DEMAND"
        ? `Accepted ${fullName(r.requester)}'s request for ${qty(r.quantity)}. It's now in your orders.`
        : r.purpose === "STOCK"
          ? `Accepted ${fullName(r.requester)}'s request for ${qty(r.quantity)} for their stock.`
          : `Accepted ${fullName(r.requester)}'s request for ${qty(r.quantity)}. You're now a supplier on their order.`,
    );

  async function reject() {
    if (!rejecting) return;
    const who = fullName(rejecting.requester);
    await run(rejecting.id, () => apiRequest("POST", `/api/offer-requests/${rejecting.id}/reject`, { reason: reason.trim() }), `Rejected ${who}'s request.`);
    setRejecting(null);
    setReason("");
  }

  async function takeBack() {
    if (!o.fromLot) return;
    const lot = o.fromLot.code;
    await run(
      "takeback",
      () => apiRequest("POST", `/api/stock/market/${o.id}/take-back`),
      `${qty(o.available)} of ${o.product} is back in ${lot}.` + (o.taken > 0 ? ` The offer closed at the ${qty(o.taken)} sold.` : " The offer was removed."),
    );
    setTakingBack(false);
  }

  return (
    <article className="border-1 surface-border border-round p-3 flex flex-column gap-3" style={o.status === "CLOSED" ? { opacity: 0.85 } : undefined}>
      <header className="flex flex-wrap justify-content-between align-items-start gap-2">
        <div className="flex flex-column gap-1">
          <span className="flex align-items-center gap-2 flex-wrap">
            <strong className="text-lg">{o.product}</strong>
            <small className="text-color-secondary">{o.category ?? "Uncategorized"}</small>
            <Tag value={state.label} icon={state.icon} severity={state.severity} />
            {o.pendingRequests > 0 && <Tag value={`${o.pendingRequests} pending`} severity="warning" rounded />}
            {o.fromLot && <Tag value={`from ${o.fromLot.code}`} icon="pi pi-box" severity="secondary" title="Posted from this stock lot" />}
            {o.producePlanId && <Tag value="before harvest" icon="pi pi-sun" severity="secondary" title="Sold from one of your produce plans (My produce)" />}
          </span>
          <small className="text-color-secondary">
            {formatLkr(o.unitPrice)} / {o.unit} · {availabilityText(o)}
            {o.location && <> · {o.location}</>}
          </small>
          {o.notes && <small className="text-color-secondary line-height-3">{o.notes}</small>}
        </div>
        <div className="flex flex-wrap gap-1">
          <Button label="Edit" icon="pi pi-pencil" size="small" text onClick={onEdit} disabled={!!busy} />
          {o.fromLot && o.available > 0 && (
            <Button
              label="Take back"
              icon="pi pi-replay"
              size="small"
              text
              onClick={() => setTakingBack(true)}
              disabled={!!busy}
              tooltip={`Put the ${qty(o.available)} that hasn't sold back into ${o.fromLot.code}`}
              tooltipOptions={{ position: "top" }}
            />
          )}
          {o.status === "DRAFT" ? (
            <Button
              label="Add to market"
              icon="pi pi-megaphone"
              size="small"
              onClick={() => onMarket("add")}
              disabled={!!busy || o.expired}
              tooltip={o.expired ? "The available-until day has passed. Edit it first." : undefined}
              tooltipOptions={{ showOnDisabled: true, position: "top" }}
            />
          ) : o.status === "OPEN" ? (
            <Button label="Close" icon="pi pi-lock" size="small" text severity="secondary" onClick={() => setStatus("CLOSED")} loading={busy === "CLOSED"} disabled={!!busy} />
          ) : (
            <Button
              label="Reopen"
              icon="pi pi-lock-open"
              size="small"
              text
              onClick={() => setStatus("OPEN")}
              loading={busy === "OPEN"}
              disabled={!!busy || o.available <= 0}
              tooltip={o.available <= 0 ? "Nothing is left. Raise the quantity to reopen it." : undefined}
              tooltipOptions={{ showOnDisabled: true, position: "top" }}
            />
          )}
          {o.status !== "DRAFT" && (
            <>
              <Button
                icon="pi pi-users"
                size="small"
                rounded
                text
                aria-label={`Change who sees ${o.product}`}
                tooltip="Change who sees it"
                tooltipOptions={{ position: "top" }}
                onClick={() => onMarket("audience")}
                disabled={!!busy}
              />
              <Button
                icon="pi pi-eye-slash"
                size="small"
                rounded
                text
                severity="danger"
                aria-label={`Remove ${o.product} from the market`}
                tooltip="Remove from market"
                tooltipOptions={{ position: "top" }}
                onClick={() => onMarket("remove")}
                disabled={!!busy}
              />
            </>
          )}
          {!hasAccepted && <Button label="Delete" icon="pi pi-trash" size="small" text severity="danger" onClick={onDelete} disabled={!!busy} />}
        </div>
      </header>

      <div className="flex flex-column gap-1">
        <span className="line-height-3">
          <span className="text-color-secondary">Available </span>
          <strong>{qty(o.available)}</strong>
          <span className="text-color-secondary"> of {qty(o.quantity)}</span>
          {o.taken > 0 && <span className="text-color-secondary"> · {qty(o.taken)} taken</span>}
        </span>
        <span
          className="flex overflow-hidden border-round"
          style={{ height: "0.4rem", background: "var(--surface-200)" }}
          role="img"
          aria-label={`${qty(o.taken)} taken of ${qty(o.quantity)}`}
        >
          <span style={{ width: `${takenPct}%`, background: "var(--green-500)" }} />
        </span>
      </div>

      <FormErrors errors={errors} />

      {rows.length > 0 && (
        <DataTable value={rows} dataKey="id" size="small" className="app-table">
          <Column
            header="Requested by"
            body={(r: OfferRequest) => (
              <span className="flex flex-column gap-1">
                <span className="flex align-items-center gap-2">
                  <span className="font-medium">{fullName(r.requester)}</span>
                  <Tag
                    value={
                      r.requesterRole === "BUYER"
                        ? "Buyer"
                        : `${r.requesterRole === "SUPPLIER" ? "Supplier" : "Seller"} · ${r.purpose === "STOCK" ? "for stock" : "for an order"}`
                    }
                    severity={r.requesterRole === "BUYER" ? "warning" : "info"}
                    rounded
                  />
                </span>
                {r.notes && <small className="text-color-secondary line-height-3">{r.notes}</small>}
              </span>
            )}
          />
          <Column
            header="Quantity"
            body={(r: OfferRequest) => (
              <span className="flex flex-column gap-1">
                <strong className="white-space-nowrap">{qty(r.quantity)}</strong>
                <small className="text-color-secondary white-space-nowrap">{formatLkr(requestTotal(r))}</small>
              </span>
            )}
          />
          <Column header="Wanted on" body={(r: OfferRequest) => <span className="white-space-nowrap">{formatDue(r.date, true)}</span>} />
          <Column
            header="Status"
            body={(r: OfferRequest) => (
              <span className="flex flex-column gap-1 align-items-start">
                <Tag value={REQUEST_STATUS_LABELS[r.status]} icon={REQUEST_STATUS_ICONS[r.status]} severity={REQUEST_STATUS_SEVERITY[r.status]} className="white-space-nowrap" />
                {r.exceedsAvailable && <small className="text-orange-500 line-height-3">More than is available ({qty(o.available)})</small>}
                {r.planRisk && (
                  <Tag value={PLAN_RISK_TAG[r.planRisk].label} title={PLAN_RISK_TAG[r.planRisk].title} icon="pi pi-exclamation-triangle" severity="danger" className="white-space-nowrap" />
                )}
                {r.status === "ACCEPTED" && r.dealOrderId && (
                  <a href={`${ordersHref}/${r.dealOrderId}`} className="text-sm">
                    View order
                  </a>
                )}
                {r.status === "REJECTED" && r.rejectReason && <small className="text-color-secondary line-height-3">“{r.rejectReason}”</small>}
              </span>
            )}
          />
          <Column
            header={<span className="p-hidden-accessible">Actions</span>}
            align="right"
            body={(r: OfferRequest) =>
              r.status === "PENDING" ? (
                <span className="flex flex-wrap justify-content-end gap-1">
                  <Button
                    type="button"
                    label="Accept"
                    icon="pi pi-check"
                    size="small"
                    text
                    onClick={() => accept(r)}
                    loading={busy === r.id}
                    disabled={!!busy || o.status !== "OPEN" || r.exceedsAvailable}
                    tooltip={r.exceedsAvailable ? "Raise the offer's quantity first: it's more than is available." : undefined}
                    tooltipOptions={{ showOnDisabled: true, position: "top" }}
                  />
                  <Button
                    type="button"
                    label="Reject"
                    icon="pi pi-times"
                    size="small"
                    text
                    severity="danger"
                    onClick={() => {
                      setErrors([]);
                      setRejecting(r);
                    }}
                    disabled={!!busy}
                  />
                </span>
              ) : null
            }
          />
        </DataTable>
      )}

      {rejecting && (
        <Dialog
          visible
          modal
          draggable={false}
          style={{ width: "30rem" }}
          breakpoints={{ "640px": "95vw" }}
          header={`Reject ${fullName(rejecting.requester)}'s request?`}
          onHide={() => !busy && setRejecting(null)}
          footer={
            <div className="flex justify-content-end gap-2">
              <Button type="button" label="Keep it" severity="secondary" outlined onClick={() => setRejecting(null)} disabled={!!busy} autoFocus />
              <Button type="button" label="Reject" severity="danger" onClick={reject} loading={!!busy} />
            </div>
          }
        >
          <div className="flex flex-column gap-2">
            <p className="m-0 line-height-3">
              Their request for {qty(rejecting.quantity)} of {o.product} will be rejected.
            </p>
            <label htmlFor="offer-reject-reason">Reason (optional, shown to them)</label>
            <InputTextarea id="offer-reject-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={300} autoResize />
          </div>
        </Dialog>
      )}
      {takingBack && o.fromLot && (
        <Dialog
          visible
          modal
          draggable={false}
          style={{ width: "30rem" }}
          breakpoints={{ "640px": "95vw" }}
          header={`Take back ${qty(o.available)} of ${o.product}?`}
          onHide={() => busy !== "takeback" && setTakingBack(false)}
          footer={
            <div className="flex justify-content-end gap-2">
              <Button type="button" label="Keep it on the market" severity="secondary" outlined onClick={() => setTakingBack(false)} disabled={busy === "takeback"} />
              <Button type="button" label="Take back" icon="pi pi-replay" loading={busy === "takeback"} onClick={takeBack} />
            </div>
          }
        >
          <p className="m-0 line-height-3">
            The {qty(o.available)} that hasn&apos;t sold goes back into {o.fromLot.code}.{" "}
            {o.taken > 0 ? `The offer closes at the ${qty(o.taken)} already sold.` : "Nothing has sold, so the offer is removed."}
            {o.pendingRequests > 0 && ` ${o.pendingRequests} pending request${o.pendingRequests === 1 ? " is" : "s are"} cancelled.`}
          </p>
        </Dialog>
      )}
    </article>
  );
}
