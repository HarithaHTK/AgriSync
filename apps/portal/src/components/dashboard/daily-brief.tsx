"use client";

import { Button } from "primereact/button";
import { Skeleton } from "primereact/skeleton";
import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api";
import { askAssistant, type DailyBrief as Brief } from "@/lib/assistant";

const ROWS = [
  { key: "market", label: "Market", icon: "pi pi-globe" },
  { key: "business", label: "Business", icon: "pi pi-chart-line" },
  { key: "stocks", label: "Stocks", icon: "pi pi-chart-bar" },
] as const;

/**
 * Top of the dashboard: the AI assistant's brief on how the market, the user's business and their stock are going
 * today. Loaded in the browser so it never holds up the page; hidden when the assistant is off or the brief fails.
 */
export function DailyBrief() {
  const [brief, setBrief] = useState<Brief | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "hidden">("loading");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const status = await apiRequest<{ enabled: boolean }>("GET", "/api/assistant/status");
      if (cancelled) return;
      if (!status.ok || !status.data.enabled) return setState("hidden");
      const res = await apiRequest<Brief>("GET", "/api/assistant/brief");
      if (cancelled) return;
      if (!res.ok) return setState("hidden");
      setBrief(res.data);
      setState("ready");
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (state === "hidden") return null;

  return (
    <section className="daily-brief mb-4" aria-label="Today's brief" aria-busy={state === "loading"}>
      <header className="flex align-items-center gap-2 mb-2">
        <i className="pi pi-sparkles daily-brief-mark" aria-hidden />
        <span className="font-semibold">Today&apos;s brief</span>
        {brief && <small className="text-color-secondary">· {brief.date}</small>}
        {brief && (
          <Button
            type="button"
            label="Ask more"
            icon="pi pi-comments"
            text
            size="small"
            className="ml-auto"
            onClick={() => askAssistant("Tell me more about today's brief. What should I do first?")}
          />
        )}
      </header>

      {state === "loading" || !brief ? (
        <div className="flex flex-column gap-2">
          <Skeleton height="1.4rem" width="70%" />
          <Skeleton height="1rem" />
          <Skeleton height="1rem" />
          <Skeleton height="1rem" width="85%" />
        </div>
      ) : (
        <>
          <p className="daily-brief-headline m-0 mb-3">{brief.headline}</p>
          <div className="grid">
            {ROWS.map((row) => (
              <div key={row.key} className="col-12 md:col-4">
                <div className="flex gap-2 align-items-start">
                  <i className={`${row.icon} daily-brief-icon`} aria-hidden />
                  <div>
                    <div className="font-semibold mb-1">{row.label}</div>
                    <div className="text-color-secondary line-height-3">{brief[row.key]}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
