"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "primereact/badge";
import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { Paginator } from "primereact/paginator";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useEffect, useMemo, useRef, useState } from "react";
import { PAGE_SIZE } from "@/lib/pagination";
import {
  CONSUMPTION_PERIODS,
  type FeedPost,
  type FeedPostEvent,
  type FeedPostEventType,
  PERIOD_LABELS,
  type SupplyRequest,
} from "@/lib/types";
import { formatPeriod } from "../consumption/period-dates";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { SupplyRequestDialog } from "./supply-request-dialog";

const ALL = "__all";
const ORDERS = "__orders";
const STATUS_FILTER = [
  { label: "Open and closed", value: ALL },
  { label: "Open", value: "OPEN" },
  { label: "Closed", value: "CLOSED" },
];
const SOURCE_FILTER = [
  { label: "Orders and demands", value: ALL },
  { label: "Sellers' and suppliers' orders", value: ORDERS },
  { label: "Buyers' demands", value: "BUYER" },
];
/** Who published a post, as a word. */
const SOURCE_LABEL = { BUYER: "Buyer", SELLER: "Seller", SUPPLIER: "Supplier" } as const;
/** Tag for an order post, by who published it. */
const ORDER_TAG = { SELLER: "Seller's order", SUPPLIER: "Supplier's order" } as const;
const PERIOD_FILTER = [{ label: "All periods", value: ALL }, ...CONSUMPTION_PERIODS.map((p) => ({ label: PERIOD_LABELS[p], value: p }))];

/** Title, icon and accent colour for each kind of history entry. */
const EVENT_META: Record<FeedPostEventType, { label: string; icon: string; color: string }> = {
  PUBLISHED: { label: "Added to the market", icon: "pi pi-megaphone", color: "var(--primary-color)" },
  INCREASED: { label: "Demand increased", icon: "pi pi-arrow-up", color: "var(--orange-500)" },
  REDUCED: { label: "Demand reduced", icon: "pi pi-arrow-down", color: "var(--blue-500)" },
  ARRANGED: { label: "Still needed updated", icon: "pi pi-sync", color: "var(--cyan-600)" },
  CLOSED: { label: "Fulfilled", icon: "pi pi-check", color: "var(--green-600)" },
  REOPENED: { label: "Reopened", icon: "pi pi-lock-open", color: "var(--orange-500)" },
  WITHDRAWN: { label: "Withdrawn", icon: "pi pi-times", color: "var(--red-500)" },
};

/** A soft tint of an accent colour that works in light and dark themes. */
const tint = (color: string, pct = 14) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

/**
 * A timestamp in the viewer's time zone. The server can't know that zone, so it renders the date in UTC and the
 * browser swaps in the local time after hydration (avoids a hydration mismatch).
 */
function LocalDateTime({ iso }: { iso: string }) {
  const [text, setText] = useState(() => formatDue(iso.slice(0, 10), true));
  useEffect(() => setText(dateTime(iso)), [iso]);
  return <time dateTime={iso}>{text}</time>;
}

/** "Just now", "5 min ago", "3 h ago", "2 days ago", then the date. */
function timeAgo(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** "Today", "Yesterday" or "Sun, 29 Nov 2026", for grouping history by day. */
function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const key = (x: Date) => x.toDateString();
  if (key(d) === key(today)) return "Today";
  if (key(d) === key(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1))) return "Yesterday";
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/**
 * The AgriSync feed, with search, filters and each post's change history. Sellers see buyers' demands; suppliers see
 * sellers' orders that still need suppliers and buyers' demands shared with suppliers. Both can request to supply.
 * Buyers see other buyers' demands, view only.
 */
export function FeedView({
  posts,
  myRequests = [],
  viewer,
  requestsHref = "",
  mineIds,
}: {
  posts: FeedPost[];
  /** The viewer's own posts (shown when they choose to): tagged, and never requestable. */
  mineIds?: Set<string>;
  /** The signed-in user's own requests. */
  myRequests?: SupplyRequest[];
  /** Buyers only view the feed: no requests. */
  viewer: "BUYER" | "SELLER" | "SUPPLIER";
  /** Their My requests page. */
  requestsHref?: string;
}) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [requesting, setRequesting] = useState<FeedPost | null>(null);
  /** The seller's pending requests, by post. */
  const pendingByPost = useMemo(() => {
    const map = new Map<string, SupplyRequest[]>();
    for (const r of myRequests) if (r.status === "PENDING" && r.postId) map.set(r.postId, [...(map.get(r.postId) ?? []), r]);
    return map;
  }, [myRequests]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("OPEN");
  const [sourceFilter, setSourceFilter] = useState<string>(ALL);
  const [periodFilter, setPeriodFilter] = useState<string>(ALL);
  const [first, setFirst] = useState(0);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter(
      (p) =>
        (statusFilter === ALL || p.status === statusFilter) &&
        (periodFilter === ALL || p.period === periodFilter) &&
        (sourceFilter === ALL || (sourceFilter === ORDERS ? p.source !== "BUYER" : p.source === sourceFilter)) &&
        (!q ||
          p.product.toLowerCase().includes(q) ||
          (p.category ?? "").toLowerCase().includes(q) ||
          `${p.postedBy.firstName} ${p.postedBy.lastName}`.toLowerCase().includes(q)),
    );
  }, [posts, search, statusFilter, periodFilter, sourceFilter]);
  const page = visible.slice(first, first + PAGE_SIZE);
  const openCount = posts.filter((p) => p.status === "OPEN").length;

  const setFilter = (fn: () => void) => {
    fn();
    setFirst(0);
  };

  return (
    <>
    <Toast ref={toast} />
    <SectionCard title={<span>Market <Tag value={`${openCount} open`} severity="success" rounded className="ml-2" /></span>} flush>
      <p className="text-color-secondary m-0 px-4 pt-3 line-height-3">
        {viewer === "BUYER" ? (
          <>
            Demands other buyers, and orders sellers and suppliers, have shared with buyers. Have extra stock? Offer to supply part of a
            post; if they accept, it becomes an order for you to deliver. &ldquo;Still needed&rdquo; is what nobody covers yet, and fulfilled or
            withdrawn posts stay here marked closed.
          </>
        ) : viewer === "SUPPLIER" ? (
          <>
            Sellers and other suppliers post the part of their orders they still need suppliers for, and buyers can share their demands
            with suppliers too. Offer to supply part of an order, or a buyer&apos;s whole demand if you can cover it. &ldquo;Still needed&rdquo; is what
            no supplier covers yet. Changes are listed in each post&apos;s history, and fulfilled or withdrawn posts stay here marked closed.
          </>
        ) : (
          <>
            Demands buyers have added to the market. &ldquo;Still needed&rdquo; is what no supplier has agreed to or delivered yet, so you can still offer
            it. Posts follow the buyer&apos;s records: changes are listed in each post&apos;s history, and fulfilled or withdrawn demands stay
            here marked closed.
          </>
        )}
      </p>
      <div className="flex flex-wrap gap-2 px-4 py-3">
        <IconField iconPosition="left" className="flex-1" style={{ minWidth: "14rem" }}>
          <InputIcon className="pi pi-search" />
          <InputText
            value={search}
            onChange={(e) => setFilter(() => setSearch(e.target.value))}
            placeholder={viewer === "SELLER" || viewer === "BUYER" ? "Search products, categories or buyers" : "Search products, categories or names"}
            aria-label="Search"
            className="w-full"
          />
        </IconField>
        <Dropdown
          value={statusFilter}
          options={STATUS_FILTER}
          onChange={(e) => setFilter(() => setStatusFilter(e.value as string))}
          aria-label="Filter by status"
          style={{ minWidth: "11rem" }}
        />
        <Dropdown
          value={sourceFilter}
          options={SOURCE_FILTER}
          onChange={(e) => setFilter(() => setSourceFilter(e.value as string))}
          aria-label="Filter by who posted"
          style={{ minWidth: "12rem" }}
        />
        <Dropdown
          value={periodFilter}
          options={PERIOD_FILTER}
          onChange={(e) => setFilter(() => setPeriodFilter(e.value as string))}
          aria-label="Filter by period"
          style={{ minWidth: "10rem" }}
        />
      </div>
      <div className="grid px-4 pb-4 m-0">
        {page.length ? (
          page.map((p) => (
            <div key={p.id} className="col-12 lg:col-6 p-2">
              <PostCard
                post={p}
                pending={pendingByPost.get(p.id) ?? []}
                showSource
                requestsHref={requestsHref}
                mine={!!mineIds?.has(p.id)}
                onRequest={mineIds?.has(p.id) ? undefined : () => setRequesting(p)}
              />
            </div>
          ))
        ) : (
          <p className="col-12 text-color-secondary m-0 py-4 text-center">
            {posts.length
              ? "No posts match your filters."
              : viewer === "SUPPLIER"
                ? "Nothing has been posted for suppliers yet."
                : viewer === "BUYER"
                  ? "Nothing has been shared with buyers yet."
                  : "Nothing has been added to the market for sellers yet."}
          </p>
        )}
      </div>
      {visible.length > PAGE_SIZE && (
        <Paginator first={first} rows={PAGE_SIZE} totalRecords={visible.length} onPageChange={(e) => setFirst(e.first)} />
      )}
    </SectionCard>
    {requesting && (
      <SupplyRequestDialog
        post={requesting}
        takenPortionIds={(pendingByPost.get(requesting.id) ?? []).map((r) => r.portionId).filter((x): x is string => !!x)}
        onClose={() => setRequesting(null)}
        onSent={(r) => {
          setRequesting(null);
          toast.current?.show({
            severity: "success",
            summary: "Request sent",
            detail: `${r.buyer.firstName} ${r.buyer.lastName} will review your offer of ${formatQty(r.quantity)} ${r.unit} of ${r.product}.`,
            life: 5000,
          });
          router.refresh();
        }}
      />
    )}
    </>
  );
}

function PostCard({
  post: p,
  pending,
  showSource,
  requestsHref,
  mine,
  onRequest,
}: {
  post: FeedPost;
  pending: SupplyRequest[];
  /** The viewer's own post. */
  mine: boolean;
  /** Tag the post as a buyer's or a seller's (suppliers see both). */
  showSource: boolean;
  requestsHref: string;
  /** Without it the post is view only (buyers): no request footer. */
  onRequest?: () => void;
}) {
  const [showHistory, setShowHistory] = useState(false);
  const qty = (n: number) => `${formatQty(n)} ${p.unit}`;
  const closed = p.status === "CLOSED";
  const withdrawn = p.events.some((e) => e.type === "WITHDRAWN");
  const arrangedPct = p.quantity ? Math.min(100, ((p.quantity - p.remaining) / p.quantity) * 100) : 100;

  return (
    <article className="border-1 surface-border border-round p-3 flex flex-column gap-2 h-full" style={closed ? { opacity: 0.8 } : undefined}>
      <header className="flex justify-content-between align-items-start gap-2">
        <span className="flex flex-column gap-1">
          <span className="flex align-items-center gap-2 flex-wrap">
            <strong className="text-lg">{p.product}</strong>
            <small className="text-color-secondary">{p.category ?? "Uncategorized"}</small>
          </span>
          <small className="text-color-secondary flex align-items-center gap-1 flex-wrap">
            <i className={`${p.source !== "BUYER" ? "pi pi-box" : "pi pi-building"} text-xs`} />
            {p.postedBy.firstName} {p.postedBy.lastName} · {SOURCE_LABEL[p.source]}
            {showSource && (
              <Tag
                value={p.source !== "BUYER" ? ORDER_TAG[p.source] : "Buyer's demand · direct"}
                severity={p.source !== "BUYER" ? "info" : "warning"}
                rounded
                className="ml-1 text-xs"
              />
            )}
          </small>
        </span>
        <span className="flex align-items-center gap-1 flex-shrink-0">
          {mine && <Tag value="Your post" icon="pi pi-user" severity="info" />}
          {closed ? (
            <Tag value={withdrawn ? "Closed · withdrawn" : "Closed · fulfilled"} icon="pi pi-lock" severity="secondary" />
          ) : (
            <Tag value="Open" icon="pi pi-megaphone" severity="success" />
          )}
          <HistoryButton count={p.events.length} onClick={() => setShowHistory(true)} />
        </span>
      </header>

      <div className="flex flex-wrap gap-4 align-items-end">
        <span className="flex flex-column">
          <small className="text-color-secondary">Still needed</small>
          <strong className="text-xl">
            <span className={closed ? "line-through" : undefined}>{qty(p.remaining)}</span>{" "}
            <span className="text-base font-normal text-color-secondary">of {qty(p.quantity)}</span>
          </strong>
        </span>
        <span className="flex flex-column">
          <small className="text-color-secondary">{p.dueDate ? "Needed by" : PERIOD_LABELS[p.period]}</small>
          <strong className="text-xl">{p.dueDate ? formatDue(p.dueDate) : formatPeriod(p)}</strong>
        </span>
      </div>

      <span className="flex flex-column gap-1">
        <span
          className="flex overflow-hidden border-round"
          style={{ height: "0.4rem", background: "var(--surface-200)" }}
          role="img"
          aria-label={`${qty(p.remaining)} still needed of ${qty(p.quantity)}`}
        >
          <span style={{ width: `${arrangedPct}%`, background: "var(--green-500)" }} />
        </span>
        {p.supplied > 0 && <small className="text-color-secondary">{qty(p.supplied)} delivered</small>}
      </span>

      {p.fulfillment === "PORTIONS" && p.portions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {p.portions.map((x) => (
            <span key={x.dueDate} className="surface-100 border-round px-2 py-1 text-sm">
              <span className="font-medium">{formatDue(x.dueDate)}</span>{" "}
              <span className="text-color-secondary">
                {x.remaining > 0 ? `${qty(x.remaining)} of ${qty(x.quantity)} needed` : `${qty(x.quantity)} agreed`}
              </span>
            </span>
          ))}
        </div>
      )}

      <small className="text-color-secondary">
        <i className="pi pi-calendar text-xs mr-1" />
        {p.dueDate && <>{PERIOD_LABELS[p.period]} {formatPeriod(p)} · </>}
        Posted <LocalDateTime iso={p.publishedAt} />
        {p.updatedAt !== p.publishedAt && <> · updated <LocalDateTime iso={p.updatedAt} /></>}
      </small>
      {p.notes && <small className="text-color-secondary line-height-3">{p.notes}</small>}

      {onRequest && !closed && (p.demandId || p.orderId) && (
        <div className="flex align-items-center justify-content-between gap-2 mt-auto pt-2">
          {pending.length ? (
            <Link href={requestsHref} className="no-underline">
              <Tag
                severity="warning"
                icon="pi pi-clock"
                value={`You requested ${pending.map((r) => `${formatQty(r.quantity)} ${r.unit}${r.portionDueDate ? ` (due ${formatDue(r.portionDueDate)})` : ""}`).join(", ")} · awaiting review`}
              />
            </Link>
          ) : (
            <small className="text-color-secondary">Can you supply this?</small>
          )}
          {/* Portioned posts can take one pending request per portion; others one in total. */}
          {(!pending.length || (p.fulfillment === "PORTIONS" && pending.length < p.portions.filter((x) => x.remaining > 0).length)) && (
            <Button type="button" label="Request to supply" icon="pi pi-send" size="small" onClick={onRequest} />
          )}
        </div>
      )}

      {showHistory && <HistoryDialog post={p} qty={qty} onClose={() => setShowHistory(false)} />}
    </article>
  );
}

/** History icon with a notification-style count (9+ above nine). */
function HistoryButton({ count, onClick }: { count: number; onClick: () => void }) {
  return (
    <button
      type="button"
      className="p-link flex align-items-center justify-content-center border-circle hover:surface-hover"
      style={{ width: "2.5rem", height: "2.5rem" }}
      onClick={onClick}
      aria-label={`History, ${count} change${count === 1 ? "" : "s"}`}
      title="History"
    >
      <i className="pi pi-history p-overlay-badge text-xl text-color-secondary">
        {count > 0 && <Badge value={count > 9 ? "9+" : String(count)} severity="danger" />}
      </i>
    </button>
  );
}

/** A post's changes, newest first, grouped by day in a centred, scrollable timeline. */
function HistoryDialog({ post: p, qty, onClose }: { post: FeedPost; qty: (n: number) => string; onClose: () => void }) {
  // Latest first. Entries from the same change share a timestamp; show the outcome (closed/reopened) above its cause.
  const outcome = (e: FeedPostEvent) => (e.type === "CLOSED" || e.type === "REOPENED" || e.type === "WITHDRAWN" ? 0 : 1);
  const events = [...p.events].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || outcome(a) - outcome(b));
  const groups: { day: string; items: FeedPostEvent[] }[] = [];
  for (const e of events) {
    const day = dayLabel(e.createdAt);
    if (groups.at(-1)?.day === day) groups.at(-1)!.items.push(e);
    else groups.push({ day, items: [e] });
  }
  const closed = p.status === "CLOSED";

  return (
    <Dialog
      visible
      modal
      dismissableMask
      draggable={false}
      style={{ width: "36rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={
        <span className="flex align-items-center gap-3">
          <span
            className="flex align-items-center justify-content-center border-circle flex-shrink-0"
            style={{ width: "2.5rem", height: "2.5rem", background: tint("var(--primary-color)"), color: "var(--primary-color)" }}
          >
            <i className="pi pi-history text-lg" />
          </span>
          <span className="flex flex-column gap-1">
            <span>{p.product} history</span>
            <small className="text-color-secondary font-normal">
              {PERIOD_LABELS[p.period]} · {formatPeriod(p)}
            </small>
          </span>
        </span>
      }
      contentStyle={{ maxHeight: "65vh", overflowY: "auto" }}
      onHide={onClose}
    >
      <div className="mx-auto flex flex-column gap-4" style={{ maxWidth: "28rem" }}>
        {/* Where the post stands now. */}
        <div className="flex align-items-center justify-content-between gap-3 border-1 surface-border border-round-lg p-3 surface-ground">
          <span className="flex flex-column gap-1">
            <small className="text-color-secondary">Still needed now</small>
            <span className="text-xl font-semibold">
              {qty(p.remaining)} <span className="text-base font-normal text-color-secondary">of {qty(p.quantity)}</span>
            </span>
          </span>
          <span className="flex flex-column align-items-end gap-1">
            <Tag value={closed ? "Closed" : "Open"} icon={closed ? "pi pi-lock" : "pi pi-megaphone"} severity={closed ? "secondary" : "success"} />
            <small className="text-color-secondary">
              {events.length} change{events.length === 1 ? "" : "s"} · latest first
            </small>
          </span>
        </div>

        {groups.map((g) => (
          <section key={g.day} className="flex flex-column gap-2">
            <h3 className="m-0 text-xs font-semibold text-color-secondary uppercase" style={{ letterSpacing: "0.06em" }}>
              {g.day}
            </h3>
            <ol className="list-none m-0 p-0">
              {g.items.map((e, i) => (
                <HistoryItem key={e.id} event={e} qty={qty} last={i === g.items.length - 1} source={p.source} />
              ))}
            </ol>
          </section>
        ))}
      </div>
    </Dialog>
  );
}

/** One change: tinted icon on a connecting line, with a card holding the title, detail and time. */
function HistoryItem({
  event: e,
  qty,
  last,
  source,
}: {
  event: FeedPostEvent;
  qty: (n: number) => string;
  last: boolean;
  source: FeedPost["source"];
}) {
  const meta = EVENT_META[e.type];
  return (
    <li className="flex gap-3">
      <span className="flex flex-column align-items-center flex-shrink-0" style={{ width: "2.25rem" }}>
        <span
          className="flex align-items-center justify-content-center border-circle"
          style={{ width: "2.25rem", height: "2.25rem", background: tint(meta.color), color: meta.color }}
        >
          <i className={meta.icon} />
        </span>
        {!last && <span className="flex-1 my-1" style={{ width: 2, minHeight: "0.75rem", background: "var(--surface-border)" }} />}
      </span>
      <div className="flex-1 border-1 surface-border border-round-lg px-3 py-2 mb-2 surface-card">
        <div className="flex justify-content-between align-items-baseline gap-2 flex-wrap">
          <span className="font-semibold">{meta.label}</span>
          <small className="text-color-secondary white-space-nowrap" title={dateTime(e.createdAt)}>
            {timeAgo(e.createdAt)}
          </small>
        </div>
        <div className="line-height-3 mt-1 text-color-secondary">{describe(e, qty, source)}</div>
      </div>
    </li>
  );
}

/** Old value struck through, then the new one: "~~100~~ → 150 kg". */
function Change({ from, to, fmt }: { from: number | null; to: number; fmt: (n: number) => string }) {
  if (from === null) return <strong className="text-color">{fmt(to)}</strong>;
  return (
    <span className="white-space-nowrap">
      <s>{formatQty(from)}</s> <i className="pi pi-arrow-right text-xs mx-1" /> <strong className="text-color">{fmt(to)}</strong>
    </span>
  );
}

/** The detail line under each entry's title. */
function describe(e: FeedPostEvent, qty: (n: number) => string, source: FeedPost["source"]) {
  switch (e.type) {
    case "PUBLISHED":
      return (
        <>
          <strong className="text-color">{qty(e.remaining)}</strong> needed of {qty(e.quantity)}
        </>
      );
    case "INCREASED":
    case "REDUCED":
      return (
        <span className="flex flex-column gap-1">
          <span>
            Quantity <Change from={e.previousQuantity} to={e.quantity} fmt={qty} />
          </span>
          {e.previousRemaining !== null && (
            <span>
              Still needed <Change from={e.previousRemaining} to={e.remaining} fmt={qty} />
            </span>
          )}
        </span>
      );
    case "ARRANGED":
      return (
        <>
          Still needed <Change from={e.previousRemaining} to={e.remaining} fmt={qty} />
        </>
      );
    case "CLOSED":
      return <>Suppliers have agreed to the whole quantity.</>;
    case "REOPENED":
      return (
        <>
          Part of the demand needs a supplier again: <strong className="text-color">{qty(e.remaining)}</strong> still needed.
        </>
      );
    case "WITHDRAWN":
      return source !== "BUYER" ? <>The {SOURCE_LABEL[source].toLowerCase()} cancelled this order.</> : <>The buyer withdrew this demand.</>;
  }
}
