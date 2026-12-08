"use client";

import { BriefCard } from "@/components/assistant/brief-card";
import { SectionBriefBody } from "@/components/assistant/section-brief-body";
import type { InsightsBrief as Brief, InsightsTab } from "@/lib/assistant";

const TABS: Record<InsightsTab, { title: string; ask: string }> = {
  business: { title: "Business brief", ask: "Tell me more about my business brief. Where can I earn more or lose less?" },
  stocks: { title: "Stock brief", ask: "Tell me more about my stock brief. What should I deal with first?" },
  market: { title: "Market insights brief", ask: "Tell me more about the market insights brief. What should I act on first?" },
  weather: { title: "Weather brief", ask: "Tell me more about my weather brief. How should I prepare?" },
  produce: { title: "Produce brief", ask: "Tell me more about my produce brief. How can I sell more of my coming harvest?" },
};

/** Icons per section key (the backend fixes each tab's sections and their labels). */
const ICONS: Record<string, string> = {
  stock: "pi pi-wallet",
  sales: "pi pi-chart-line",
  costs: "pi pi-arrow-down-right",
  inStock: "pi pi-box",
  attention: "pi pi-clock",
  waste: "pi pi-trash",
  short: "pi pi-arrow-down",
  covered: "pi pi-check-circle",
  outlook: "pi pi-calendar",
  now: "pi pi-sun",
  forecast: "pi pi-cloud",
  floods: "pi pi-exclamation-circle",
  pipeline: "pi pi-sun",
  sold: "pi pi-tag",
  results: "pi pi-chart-pie",
};

/**
 * Top of an Insights tab: the AI assistant's detailed brief on what the tab shows, written from the same insights tools
 * the MCP server offers for that tab: three sections, what this user could do, and a risk to watch.
 */
export function InsightsBrief({ tab }: { tab: InsightsTab }) {
  const { title, ask } = TABS[tab];
  return (
    <BriefCard<Brief>
      title={title}
      storageKey={`agrisync.insightsBrief.${tab}.collapsed`}
      path={`/api/assistant/insights-brief/${tab}`}
      askQuestion={ask}
      render={(brief) => <SectionBriefBody brief={brief} icons={ICONS} />}
    />
  );
}
