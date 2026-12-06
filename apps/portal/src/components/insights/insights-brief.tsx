"use client";

import { BriefCard, BriefItem } from "@/components/assistant/brief-card";
import type { InsightsBrief as Brief, InsightsTab } from "@/lib/assistant";

const TABS: Record<InsightsTab, { title: string; ask: string }> = {
  business: { title: "Business brief", ask: "Tell me more about my business brief. Where can I earn more or lose less?" },
  stocks: { title: "Stock brief", ask: "Tell me more about my stock brief. What should I deal with first?" },
  market: { title: "Market insights brief", ask: "Tell me more about the market insights brief. What should I act on first?" },
  weather: { title: "Weather brief", ask: "Tell me more about my weather brief. How should I prepare?" },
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
      render={(brief) => (
        <>
          <p className="daily-brief-headline m-0 mb-3">{brief.headline}</p>
          <div className="grid">
            {brief.sections.map((s) => (
              <div key={s.key} className="col-12 md:col-4">
                <BriefItem icon={ICONS[s.key] ?? "pi pi-info-circle"} label={s.label}>
                  {s.text}
                </BriefItem>
              </div>
            ))}
          </div>
          <div className="grid mt-1">
            {brief.actions.length > 0 && (
              <div className="col-12 md:col-8">
                <BriefItem icon="pi pi-bolt" label="What to do">
                  <ul className="brief-list">
                    {brief.actions.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </BriefItem>
              </div>
            )}
            {brief.watch && (
              <div className="col-12 md:col-4">
                <BriefItem icon="pi pi-exclamation-triangle" label="Watch out">
                  {brief.watch}
                </BriefItem>
              </div>
            )}
          </div>
        </>
      )}
    />
  );
}
