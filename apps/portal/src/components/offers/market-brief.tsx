"use client";

import { BriefCard, BriefItem } from "@/components/assistant/brief-card";
import type { MarketBrief as Brief } from "@/lib/assistant";

const COLUMNS = [
  { key: "demand", label: "Demand", icon: "pi pi-megaphone" },
  { key: "supply", label: "For sale & coming", icon: "pi pi-shop" },
  { key: "prices", label: "Prices", icon: "pi pi-tag" },
] as const;

/**
 * Top of the Market page: the AI assistant's market brief, written from the same market tools the MCP server offers
 * (market insights, open demands, open offers): demand, supply, prices, what this user could do, and a risk to watch.
 */
export function MarketBrief() {
  return (
    <BriefCard<Brief>
      title="Market brief"
      storageKey="agrisync.marketBrief.collapsed"
      path="/api/assistant/market-brief"
      askQuestion="Tell me more about the market brief. What should I act on first?"
      render={(brief) => (
        <>
          <p className="daily-brief-headline m-0 mb-3">{brief.headline}</p>
          <div className="grid">
            {COLUMNS.map((col) => (
              <div key={col.key} className="col-12 md:col-4">
                <BriefItem icon={col.icon} label={col.label}>
                  {brief[col.key]}
                </BriefItem>
              </div>
            ))}
          </div>
          <div className="grid mt-1">
            {brief.opportunities.length > 0 && (
              <div className="col-12 md:col-8">
                <BriefItem icon="pi pi-bolt" label="Opportunities">
                  <ul className="brief-list">
                    {brief.opportunities.map((o, i) => (
                      <li key={i}>{o}</li>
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
