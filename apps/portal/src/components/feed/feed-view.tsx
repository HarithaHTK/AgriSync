"use client";

import { Badge } from "primereact/badge";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { Paginator } from "primereact/paginator";
import { Tag } from "primereact/tag";
import { Timeline } from "primereact/timeline";
import { useMemo, useState } from "react";
import { PAGE_SIZE } from "@/lib/pagination";
import { CONSUMPTION_PERIODS, type FeedPost, type FeedPostEvent, type FeedPostEventType, PERIOD_LABELS } from "@/lib/types";
import { formatPeriod } from "../consumption/period-dates";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";

const ALL = "__all";
const STATUS_FILTER = [
  { label: "Open and closed", value: ALL },
  { label: "Open", value: "OPEN" },
  { label: "Closed", value: "CLOSED" },
];
const PERIOD_FILTER = [{ label: "All periods", value: ALL }, ...CONSUMPTION_PERIODS.map((p) => ({ label: PERIOD_LABELS[p], value: p }))];

const EVENT_ICONS: Record<FeedPostEventType, { icon: string; color: string }> = {
  PUBLISHED: { icon: "pi pi-megaphone", color: "var(--primary-color)" },
  INCREASED: { icon: "pi pi-arrow-up", color: "var(--orange-500)" },
  REDUCED: { icon: "pi pi-arrow-down", color: "var(--blue-500)" },
  ARRANGED: { icon: "pi pi-sync", color: "var(--surface-500)" },
  CLOSED: { icon: "pi pi-lock", color: "var(--green-600)" },
  REOPENED: { icon: "pi pi-lock-open", color: "var(--orange-500)" },
  WITHDRAWN: { icon: "pi pi-times", color: "var(--red-500)" },
};

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Read-only feed of buyers' published demands, with search, filters and each post's change history. */
export function FeedView({ posts }: { posts: FeedPost[] }) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("OPEN");
  const [periodFilter, setPeriodFilter] = useState<string>(ALL);
  const [first, setFirst] = useState(0);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter(
      (p) =>
        (statusFilter === ALL || p.status === statusFilter) &&
        (periodFilter === ALL || p.period === periodFilter) &&
        (!q ||
          p.product.toLowerCase().includes(q) ||
          (p.category ?? "").toLowerCase().includes(q) ||
          `${p.buyer.firstName} ${p.buyer.lastName}`.toLowerCase().includes(q)),
    );
  }, [posts, search, statusFilter, periodFilter]);
  const page = visible.slice(first, first + PAGE_SIZE);
  const openCount = posts.filter((p) => p.status === "OPEN").length;

  const setFilter = (fn: () => void) => {
    fn();
    setFirst(0);
  };

  return (
    <SectionCard title={<span>AgriSync feed <Tag value={`${openCount} open`} severity="success" rounded className="ml-2" /></span>} flush>
      <p className="text-color-secondary m-0 px-4 pt-3 line-height-3">
        Demands published by buyers. &ldquo;Still needed&rdquo; is what no supplier has agreed to or delivered yet, so you can still offer
        it. Posts follow the buyer&apos;s records: changes are listed in each post&apos;s history, and fulfilled or withdrawn demands stay
        here marked closed.
      </p>
      <div className="flex flex-wrap gap-2 px-4 py-3">
        <IconField iconPosition="left" className="flex-1" style={{ minWidth: "14rem" }}>
          <InputIcon className="pi pi-search" />
          <InputText
            value={search}
            onChange={(e) => setFilter(() => setSearch(e.target.value))}
            placeholder="Search products, categories or buyers"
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
          value={periodFilter}
          options={PERIOD_FILTER}
          onChange={(e) => setFilter(() => setPeriodFilter(e.value as string))}
          aria-label="Filter by period"
          style={{ minWidth: "10rem" }}
        />
      </div>
      <div className="flex flex-column gap-3 px-4 pb-4">
        {page.length ? (
          page.map((p) => <PostCard key={p.id} post={p} />)
        ) : (
          <p className="text-color-secondary m-0 py-4 text-center">
            {posts.length ? "No posts match your filters." : "No buyer has published a demand yet."}
          </p>
        )}
      </div>
      {visible.length > PAGE_SIZE && (
        <Paginator first={first} rows={PAGE_SIZE} totalRecords={visible.length} onPageChange={(e) => setFirst(e.first)} />
      )}
    </SectionCard>
  );
}

function PostCard({ post: p }: { post: FeedPost }) {
  const [showHistory, setShowHistory] = useState(false);
  const qty = (n: number) => `${formatQty(n)} ${p.unit}`;
  const closed = p.status === "CLOSED";
  const withdrawn = p.events.some((e) => e.type === "WITHDRAWN");
  const arrangedPct = p.quantity ? Math.min(100, ((p.quantity - p.remaining) / p.quantity) * 100) : 100;

  return (
    <article className="border-1 surface-border border-round p-3 flex flex-column gap-3" style={closed ? { opacity: 0.85 } : undefined}>
      <header className="flex flex-wrap justify-content-between align-items-start gap-2">
        <div className="flex flex-column gap-1">
          <span className="flex align-items-center gap-2 flex-wrap">
            <strong className="text-lg">{p.product}</strong>
            <small className="text-color-secondary">{p.category ?? "Uncategorized"}</small>
          </span>
          <small className="text-color-secondary">
            {PERIOD_LABELS[p.period]} · {formatPeriod(p)} · posted by {p.buyer.firstName} {p.buyer.lastName} on {dateTime(p.publishedAt)}
            {p.updatedAt !== p.publishedAt && <> · updated {dateTime(p.updatedAt)}</>}
          </small>
        </div>
        <div className="flex align-items-center gap-3">
          {closed ? (
            <Tag value={withdrawn ? "Closed · withdrawn" : "Closed · fulfilled"} icon="pi pi-lock" severity="secondary" />
          ) : (
            <Tag value="Open" icon="pi pi-megaphone" severity="success" />
          )}
          <HistoryButton count={p.events.length} onClick={() => setShowHistory(true)} />
        </div>
      </header>

      <div className="flex flex-column gap-1">
        <span className="line-height-3">
          <span className="text-color-secondary">Still needed </span>
          <strong className={closed ? "line-through" : undefined}>{qty(p.remaining)}</strong>
          <span className="text-color-secondary"> of {qty(p.quantity)}</span>
          {p.supplied > 0 && <span className="text-color-secondary"> · {qty(p.supplied)} delivered</span>}
        </span>
        <span
          className="flex overflow-hidden border-round"
          style={{ height: "0.4rem", background: "var(--surface-200)" }}
          role="img"
          aria-label={`${qty(p.remaining)} still needed of ${qty(p.quantity)}`}
        >
          <span style={{ width: `${arrangedPct}%`, background: "var(--green-500)" }} />
        </span>
      </div>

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

      {p.notes && <p className="m-0 line-height-3">{p.notes}</p>}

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

/** A post's changes, newest first, in a scrollable dialog. */
function HistoryDialog({ post: p, qty, onClose }: { post: FeedPost; qty: (n: number) => string; onClose: () => void }) {
  const events = [...p.events].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <Dialog
      visible
      modal
      dismissableMask
      draggable={false}
      style={{ width: "34rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={
        <span className="flex flex-column gap-1">
          <span>History · {p.product}</span>
          <small className="text-color-secondary font-normal">
            {PERIOD_LABELS[p.period]} · {formatPeriod(p)} · {events.length} change{events.length === 1 ? "" : "s"}, latest first
          </small>
        </span>
      }
      contentStyle={{ maxHeight: "60vh", overflowY: "auto" }}
      onHide={onClose}
    >
      {/* Line down the middle: time on the left, what changed on the right. */}
      <Timeline
        value={events}
        marker={(e: FeedPostEvent) => <i className={EVENT_ICONS[e.type].icon} style={{ color: EVENT_ICONS[e.type].color }} />}
        opposite={(e: FeedPostEvent) => <small className="text-color-secondary white-space-nowrap">{dateTime(e.createdAt)}</small>}
        content={(e: FeedPostEvent) => <span className="block line-height-3 pb-3">{describe(e, qty)}</span>}
      />
    </Dialog>
  );
}

/** Old value struck through, then the new one: "~~100~~ → 150 kg". */
function Change({ from, to, fmt }: { from: number | null; to: number; fmt: (n: number) => string }) {
  if (from === null) return <strong>{fmt(to)}</strong>;
  return (
    <>
      <s className="text-color-secondary">{formatQty(from)}</s> → <strong>{fmt(to)}</strong>
    </>
  );
}

function describe(e: FeedPostEvent, qty: (n: number) => string) {
  switch (e.type) {
    case "PUBLISHED":
      return (
        <>
          Published: {qty(e.remaining)} needed of {qty(e.quantity)}
        </>
      );
    case "INCREASED":
    case "REDUCED":
      return (
        <>
          Demand {e.type === "INCREASED" ? "increased" : "reduced"}: <Change from={e.previousQuantity} to={e.quantity} fmt={qty} />
          {e.previousRemaining !== null && (
            <>
              {" "}
              · still needed <Change from={e.previousRemaining} to={e.remaining} fmt={qty} />
            </>
          )}
        </>
      );
    case "ARRANGED":
      return (
        <>
          Still needed <Change from={e.previousRemaining} to={e.remaining} fmt={qty} />
        </>
      );
    case "CLOSED":
      return <>Fulfilled: suppliers have agreed to the whole quantity</>;
    case "REOPENED":
      return <>Reopened: part of the demand needs a supplier again</>;
    case "WITHDRAWN":
      return <>Closed: withdrawn by the buyer</>;
  }
}
