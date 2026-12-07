"use client";

import { BriefCard, BriefItem } from "@/components/assistant/brief-card";
import type { DailyBrief as Brief } from "@/lib/assistant";

// Produce is only in suppliers' briefs, in the order their dashboard shows it.
const ROWS = [
  { key: "market", label: "Market", icon: "pi pi-globe" },
  { key: "produce", label: "Produce", icon: "pi pi-sun" },
  { key: "business", label: "Business", icon: "pi pi-chart-line" },
  { key: "stocks", label: "Stocks", icon: "pi pi-chart-bar" },
] as const;

/** Top of the dashboard: the AI assistant's brief on how the market, the user's business and their stock (and, for suppliers, their produce) are going today. */
export function DailyBrief() {
  return (
    <BriefCard<Brief>
      title="Today's brief"
      storageKey="agrisync.brief.collapsed"
      path="/api/assistant/brief"
      askQuestion="Tell me more about today's brief. What should I do first?"
      render={(brief) => {
        const rows = ROWS.filter((row) => row.key !== "produce" || brief.produce !== undefined);
        return (
          <>
            <p className="daily-brief-headline m-0 mb-3">{brief.headline}</p>
            <div className="grid">
              {rows.map((row) => (
                <div key={row.key} className={`col-12 ${rows.length > 3 ? "md:col-6 xl:col-3" : "md:col-4"}`}>
                  <BriefItem icon={row.icon} label={row.label}>
                    {brief[row.key]}
                  </BriefItem>
                </div>
              ))}
            </div>
          </>
        );
      }}
    />
  );
}
