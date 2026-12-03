"use client";

import { useRouter } from "next/navigation";
import { Toast } from "primereact/toast";
import { useRef, useState } from "react";
import {
  type DealRow,
  exportDeals,
  exportStocks,
  importSummary,
  ORDER_TEMPLATE,
  REQUEST_TEMPLATE,
  STOCK_TEMPLATE,
  UNITS,
} from "@/lib/trade-transfer";
import type { ProduceOffer } from "@/lib/types";
import { CsvImportDialog } from "./csv-import-dialog";
import { ExportDialog } from "./export-dialog";
import { TransferButtons } from "./transfer-buttons";

const LIMITS = <li>Up to 1,000 rows and 1 MB per file.</li>;

const TRADER_HELP = (
  <li>
    <strong>trader_name</strong> and <strong>trader_email</strong> (required), <strong>trader_phone</strong> (optional): who the deal
    was with. The email links it to their AgriSync account; if they aren&apos;t on AgriSync yet, they&apos;re added to your Traders
    under Not on AgriSync, ready to invite.
  </li>
);

const DEAL_HELP = (
  <>
    <li>
      <strong>date</strong> (required, YYYY-MM-DD, not in the future), <strong>product</strong>, <strong>quantity</strong>,{" "}
      <strong>unit</strong> ({UNITS}) and <strong>unit_price</strong> in LKR (required).
    </li>
    {TRADER_HELP}
    <li>
      <strong>notes</strong> (optional).
    </li>
  </>
);

/** Toast + refresh after an upload, shared by the pages below. */
function useDone() {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const done = (detail: string) => {
    toast.current?.show({ severity: "success", summary: "Uploaded", detail, life: 6000 });
    router.refresh();
  };
  return { toast, done };
}

/** Download / Upload for My stocks. */
export function StocksTransfer({ offers }: { offers: ProduceOffer[] }) {
  const { toast, done } = useDone();
  const [open, setOpen] = useState<"import" | "export" | null>(null);
  return (
    <>
      <Toast ref={toast} />
      <TransferButtons size="small" onDownload={() => setOpen("export")} onUpload={() => setOpen("import")} />
      {open === "export" && (
        <ExportDialog title="Download My stocks" rowCount={offers.length} noun="entries" onExport={(f) => exportStocks(f, offers)} onClose={() => setOpen(null)}>
          <small className="text-color-secondary line-height-3">
            Everything in My stocks. The CSV can be uploaded again: entries you already have are skipped.
          </small>
        </ExportDialog>
      )}
      {open === "import" && (
        <CsvImportDialog
          title="Upload stock"
          templateName="my-stocks-template.csv"
          templateRows={STOCK_TEMPLATE}
          previewEndpoint="/api/offers/import/preview"
          importEndpoint="/api/offers/import"
          noun="entries"
          help={
            <ul className="m-0 pl-3">
              <li>
                <strong>product</strong>, <strong>quantity</strong>, <strong>unit</strong> ({UNITS}), <strong>unit_price</strong> in LKR
                and <strong>available_from</strong> (YYYY-MM-DD) are required.
              </li>
              <li>
                <strong>category</strong>, <strong>available_until</strong>, <strong>location</strong>, <strong>notes</strong> (optional).
              </li>
              <li>
                <strong>status</strong>: <em>draft</em> (default; add it to the market when you&apos;re ready) or <em>closed</em> (past
                stock, kept as a record). Uploads never go straight to the market.
              </li>
              <li>An entry you already have (same product, unit, date, quantity and price) is rejected.</li>
              {LIMITS}
            </ul>
          }
          onClose={() => setOpen(null)}
          onImported={(r) => {
            setOpen(null);
            done(importSummary(r, "entry", "entries"));
          }}
        />
      )}
    </>
  );
}

/**
 * Download / Upload for Orders and My requests. Downloads cover the tab you're on (`rows`); uploads take either side
 * (the `direction` column) and are saved as read-only history only you see.
 */
export function DealsTransfer({ kind, title, rows }: { kind: "orders" | "requests"; title: string; rows: DealRow[] }) {
  const { toast, done } = useDone();
  const [open, setOpen] = useState<"import" | "export" | null>(null);
  const orders = kind === "orders";
  return (
    <>
      <Toast ref={toast} />
      <TransferButtons size="small" onDownload={() => setOpen("export")} onUpload={() => setOpen("import")} />
      {open === "export" && (
        <ExportDialog title={`Download ${title.toLowerCase()}`} rowCount={rows.length} noun={kind} onExport={(f) => exportDeals(f, kind, title, rows)} onClose={() => setOpen(null)}>
          <small className="text-color-secondary line-height-3">
            The {title} tab. The CSV uses the upload columns, so it can be uploaded again: deals already recorded are skipped.
          </small>
        </ExportDialog>
      )}
      {open === "import" && (
        <CsvImportDialog
          title={orders ? "Upload past orders" : "Upload past requests"}
          templateName={orders ? "orders-template.csv" : "requests-template.csv"}
          templateRows={orders ? ORDER_TEMPLATE : REQUEST_TEMPLATE}
          previewEndpoint={orders ? "/api/orders/import/preview" : "/api/requests/import/preview"}
          importEndpoint={orders ? "/api/orders/import" : "/api/requests/import"}
          noun={kind}
          help={
            <ul className="m-0 pl-3">
              {orders ? (
                <li>
                  <strong>direction</strong> (required): <em>to_fill</em> (you sold to them) or <em>placed</em> (you bought from them).
                  <strong> status</strong>: <em>delivered</em> (default) or <em>cancelled</em>.
                </li>
              ) : (
                <li>
                  <strong>direction</strong> (required): <em>selling</em> (you offered to supply them) or <em>buying</em> (you asked them for
                  stock). <strong>status</strong> (required): <em>accepted</em>, <em>rejected</em>, <em>withdrawn</em> or <em>cancelled</em>,
                  with an optional <strong>reject_reason</strong>. Accepted selling requests also show as delivered orders.
                </li>
              )}
              {DEAL_HELP}
              <li>Saved as read-only history that only you see: the other trader doesn&apos;t get it. A deal already recorded is rejected.</li>
              {LIMITS}
            </ul>
          }
          onClose={() => setOpen(null)}
          onImported={(r) => {
            setOpen(null);
            done(importSummary(r, orders ? "order" : "request"));
          }}
        />
      )}
    </>
  );
}
