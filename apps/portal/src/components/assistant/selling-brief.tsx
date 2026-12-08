"use client";

import { BriefCard } from "@/components/assistant/brief-card";
import { SectionBriefBody } from "@/components/assistant/section-brief-body";
import type { SellingBrief as Brief, SellingPage } from "@/lib/assistant";

const PAGES: Record<SellingPage, { title: string; ask: string }> = {
  stocks: { title: "Stock brief", ask: "Tell me more about my stock brief. What should I sell or use first?" },
  orders: { title: "Orders brief", ask: "Tell me more about my orders brief. What should I deliver or source first?" },
  requests: { title: "Requests brief", ask: "Tell me more about my requests brief. Which requests should I deal with first?" },
  produce: { title: "Produce brief", ask: "Tell me more about my produce brief. How can I sell more of my harvest ahead?" },
};

/** Icons per section key (the backend fixes each page's sections and their labels). */
const ICONS: Record<string, string> = {
  inStock: "pi pi-box",
  onMarket: "pi pi-shop",
  attention: "pi pi-clock",
  due: "pi pi-calendar",
  sourcing: "pi pi-truck",
  money: "pi pi-wallet",
  reply: "pi pi-inbox",
  selling: "pi pi-arrow-up-right",
  buying: "pi pi-arrow-down-left",
  harvests: "pi pi-sun",
  committed: "pi pi-check-circle",
  risks: "pi pi-exclamation-circle",
};

/**
 * Top of a Selling page (My stocks, Orders, My requests, My produce): the AI assistant's detailed brief, written from
 * the same selling tools the MCP server offers for that page: three sections, what this user could do, and a risk.
 */
export function SellingBrief({ page }: { page: SellingPage }) {
  const { title, ask } = PAGES[page];
  return (
    <BriefCard<Brief>
      title={title}
      storageKey={`agrisync.sellingBrief.${page}.collapsed`}
      path={`/api/assistant/selling-brief/${page}`}
      askQuestion={ask}
      render={(brief) => <SectionBriefBody brief={brief} icons={ICONS} />}
    />
  );
}
