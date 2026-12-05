"use client";

import Link from "next/link";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dialog } from "primereact/dialog";
import { InputNumber } from "primereact/inputnumber";
import { RadioButton } from "primereact/radiobutton";
import { Tag } from "primereact/tag";
import { useState } from "react";
import { apiRequest } from "@/lib/api";
import { formatLkr, type ReceiveStockResult, type SellerIncoming, type TraderPortalPath } from "@/lib/types";
import { FormErrors } from "../form-errors";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";

const STATUS_LABELS: Record<SellerIncoming["status"], string> = { ACCEPTED: "Accepted", PENDING: "Pending", CONFIRMED: "Confirmed", AGREED: "Agreed" };
const CROP_LABELS = { PLANNED: "Planned", PLANTED: "Planted", GROWING: "Growing" } as const;
const CROP_SEVERITY = { PLANNED: "secondary", PLANTED: "info", GROWING: "warning" } as const;
const STATUS_SEVERITY: Record<SellerIncoming["status"], "info" | "warning" | "success"> = {
  ACCEPTED: "info",
  PENDING: "warning",
  CONFIRMED: "success",
  AGREED: "success",
};

/**
 * Supply the seller asked for that hasn't arrived yet: purchases for their stock and suppliers' pieces of their
 * orders, soonest first. Receive puts it into stock as a lot (batch), or sends an order piece straight to the buyer.
 */
export function SellerIncomingPanel({
  incoming,
  onReceived,
  basePath = "/seller",
}: {
  incoming: SellerIncoming[];
  /** The portal the links point into. */
  basePath?: TraderPortalPath;
  /** After receiving: the result, and the item it was for. */
  onReceived: (result: ReceiveStockResult, item: SellerIncoming) => void;
}) {
  const [receiving, setReceiving] = useState<SellerIncoming | null>(null);
  const totals = new Map<string, number>();
  for (const r of incoming) totals.set(r.unit, (totals.get(r.unit) ?? 0) + r.quantity);

  return (
    <SectionCard
      flush
      title="On its way to you"
      actions={
        totals.size > 0 && (
          <span className="font-medium">
            {[...totals].map(([unit, qty]) => `${formatQty(qty)} ${unit}`).join(" + ")} in total
          </span>
        )
      }
    >
      <p className="px-4 pt-3 m-0 text-color-secondary line-height-3">
        Stock you bought and suppliers&apos; pieces of your orders that you haven&apos;t received yet. When it arrives, receive it: check its
        quality and store it as a lot (batch) with its own code, or pass an order piece straight to the buyer.
      </p>
      <DataTable
        value={incoming}
        dataKey="id"
        className="app-table mt-2"
        emptyMessage="Nothing on its way. Request stock on the Market, or add suppliers to your orders."
      >
        <Column
          header="Product"
          body={(r: SellerIncoming) => (
            <div className="flex flex-column gap-1">
              <span className="font-medium">{r.product}</span>
              {r.kind === "PIECE" ? (
                <Link href={`${basePath}/orders/${r.orderId}`} className="text-sm no-underline">
                  <i className="pi pi-shopping-cart text-xs mr-1" />
                  For {r.orderBuyer}&apos;s order
                </Link>
              ) : r.kind === "PRODUCE" ? (
                <Link href={`${basePath}/my-produce`} className="text-sm no-underline">
                  <i className="pi pi-sun text-xs mr-1" />
                  Your own produce{r.notes ? ` · ${r.notes}` : ""}
                </Link>
              ) : r.kind === "SUPPLY" ? (
                <Link href={`${basePath}/supply-demand?tab=supply`} className="text-sm no-underline">
                  <i className="pi pi-arrow-right-arrow-left text-xs mr-1" />
                  For your stock demand · {r.demandLabel}
                </Link>
              ) : (
                <small className="text-color-secondary">
                  <i className="pi pi-box text-xs mr-1" />
                  For your stock{r.kind === "TRADE" ? " · off-market" : ""}
                </small>
              )}
            </div>
          )}
        />
        <Column header="Supplier" body={(r: SellerIncoming) => (r.kind === "PRODUCE" ? <span>You (own produce)</span> : r.supplierName)} />
        <Column header="Due" body={(r: SellerIncoming) => <span className="white-space-nowrap">{formatDue(r.date, true)}</span>} />
        <Column header="Quantity" body={(r: SellerIncoming) => <span className="white-space-nowrap">{`${formatQty(r.quantity)} ${r.unit}`}</span>} />
        <Column header="Unit price" body={(r: SellerIncoming) => (r.unitPrice !== null ? formatLkr(r.unitPrice) : "—")} />
        <Column
          header="Status"
          body={(r: SellerIncoming) =>
            r.kind === "PRODUCE" && r.cropStatus ? (
              <Tag value={CROP_LABELS[r.cropStatus]} severity={CROP_SEVERITY[r.cropStatus]} />
            ) : (
              <Tag value={STATUS_LABELS[r.status]} severity={STATUS_SEVERITY[r.status]} />
            )
          }
        />
        <Column
          header={<span className="p-hidden-accessible">Actions</span>}
          align="right"
          body={(r: SellerIncoming) => (
            <Button
              type="button"
              label={r.kind === "PRODUCE" ? "Harvest" : "Receive"}
              icon={r.kind === "PRODUCE" ? "pi pi-sun" : "pi pi-download"}
              size="small"
              outlined
              onClick={() => setReceiving(r)}
            />
          )}
        />
      </DataTable>
      {receiving && (
        <ReceiveDialog
          item={receiving}
          onClose={() => setReceiving(null)}
          onReceived={(result) => {
            const item = receiving;
            setReceiving(null);
            onReceived(result, item);
          }}
        />
      )}
    </SectionCard>
  );
}

/** What arrived: into stock (a lot, with how much arrived) or, for order pieces, straight to the buyer. */
export function ReceiveDialog({
  item,
  onClose,
  onReceived,
}: {
  item: Pick<SellerIncoming, "kind" | "id" | "product" | "unit" | "quantity" | "supplierName" | "orderBuyer"> & { unitPrice?: number | null };
  onClose: () => void;
  onReceived: (result: ReceiveStockResult) => void;
}) {
  const [mode, setMode] = useState<"STOCK" | "DIRECT">("STOCK");
  const [quantity, setQuantity] = useState<number | null>(item.quantity);
  /** A supply on a stock demand needs a price to be marked supplied. */
  const needsPrice = item.kind === "SUPPLY" && (item.unitPrice ?? null) === null;
  /** The supplier's own crop: how much was harvested, which can be more than expected. */
  const produce = item.kind === "PRODUCE";
  const [unitPrice, setUnitPrice] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  async function save() {
    if (mode === "STOCK" && (!quantity || quantity <= 0)) return setErrors([produce ? "Enter how much you harvested." : "Enter how much arrived."]);
    if (needsPrice && unitPrice === null) return setErrors(["Enter the unit price you pay."]);
    setBusy(true);
    const result = await apiRequest<ReceiveStockResult>("POST", "/api/stock/seller/receive", {
      kind: item.kind,
      id: item.id,
      mode,
      ...(mode === "STOCK" && quantity !== item.quantity ? { quantity } : {}),
      ...(needsPrice ? { unitPrice } : {}),
    });
    setBusy(false);
    if (!result.ok) return setErrors(result.errors);
    onReceived(result.data);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "32rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={`${produce ? "Harvest" : "Receive"} ${item.product}`}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button
            type="button"
            label={produce ? "Harvest into stock" : mode === "STOCK" ? "Receive into stock" : "Received, deliver directly"}
            icon="pi pi-check"
            onClick={save}
            loading={busy}
          />
        </div>
      }
    >
      <FormErrors errors={errors} />
      {produce ? (
        <p className="mt-0 line-height-3">
          You expected {formatQty(item.quantity)} {item.unit} from your own crop. Harvesting marks the crop harvested under My produce and
          puts what came in into your stock as a new lot.
        </p>
      ) : (
        <p className="mt-0 line-height-3">
          {formatQty(item.quantity)} {item.unit} from {item.supplierName}
          {item.kind === "PIECE" && item.orderBuyer ? `, for ${item.orderBuyer}'s order` : ""}.
        </p>
      )}
      {item.kind === "PIECE" && (
        <div className="flex flex-column gap-3 mb-3">
          <label className="flex align-items-start gap-2 cursor-pointer">
            <RadioButton inputId="mode-stock" name="mode" value="STOCK" checked={mode === "STOCK"} onChange={() => setMode("STOCK")} />
            <span className="line-height-3">
              <strong>Store in stock</strong>
              <br />
              <small className="text-color-secondary">
                It becomes a lot with its own code for the quality check, and is assigned to this order (outgoing) until you deliver it.
              </small>
            </span>
          </label>
          <label className="flex align-items-start gap-2 cursor-pointer">
            <RadioButton inputId="mode-direct" name="mode" value="DIRECT" checked={mode === "DIRECT"} onChange={() => setMode("DIRECT")} />
            <span className="line-height-3">
              <strong>Deliver directly to the buyer</strong>
              <br />
              <small className="text-color-secondary">It goes to the buyer with the order and doesn&apos;t enter your stock.</small>
            </span>
          </label>
        </div>
      )}
      {mode === "STOCK" && (
        <div className="flex flex-column gap-2">
          <label htmlFor="received-qty" className="font-medium">
            {produce ? "How much you harvested" : "How much arrived"} ({item.unit})
          </label>
          <InputNumber
            inputId="received-qty"
            value={quantity}
            onValueChange={(e) => setQuantity(e.value ?? null)}
            min={0}
            max={produce ? undefined : item.quantity}
            maxFractionDigits={3}
          />
          {needsPrice && (
            <>
              <label htmlFor="received-price" className="font-medium mt-2">
                Unit price you pay (LKR / {item.unit})
              </label>
              <InputNumber inputId="received-price" value={unitPrice} onValueChange={(e) => setUnitPrice(e.value ?? null)} min={0} maxFractionDigits={2} />
            </>
          )}
          <small className="text-color-secondary line-height-3">
            After receiving, record its quality check so the lot can be assigned to orders.
          </small>
        </div>
      )}
    </Dialog>
  );
}
