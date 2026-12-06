"use client";

import { Button } from "primereact/button";
import { Skeleton } from "primereact/skeleton";
import { useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { askAssistant, type DailyBrief as Brief } from "@/lib/assistant";

const ROWS = [
  { key: "market", label: "Market", icon: "pi pi-globe" },
  { key: "business", label: "Business", icon: "pi pi-chart-line" },
  { key: "stocks", label: "Stocks", icon: "pi pi-chart-bar" },
] as const;

/** Remembered per browser: the brief was closed to its sparkle icon. */
const COLLAPSED_KEY = "agrisync.brief.collapsed";

/**
 * Top of the dashboard: the AI assistant's brief on how the market, the user's business and their stock are going
 * today. It can be closed to a sparkle icon (remembered per browser) and opened again from it. Loaded in the browser,
 * and only while open, so it never holds up the page or spends a Gemini call nobody reads. Hidden when the assistant
 * is off or the brief fails.
 */
export function DailyBrief() {
  // init: localStorage not read yet (render nothing, so there's no flash of the wrong state).
  const [collapsed, setCollapsed] = useState<boolean | "init">("init");
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [failed, setFailed] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  const focusClose = useRef(false);

  useEffect(() => {
    let saved = false;
    try {
      saved = localStorage.getItem(COLLAPSED_KEY) === "1";
    } catch {}
    setCollapsed(saved);
  }, []);

  // Is the assistant set up at all? Decides whether the card or its icon shows.
  useEffect(() => {
    let cancelled = false;
    apiRequest<{ enabled: boolean }>("GET", "/api/assistant/status").then((res) => {
      if (!cancelled) setEnabled(res.ok && res.data.enabled);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch the brief only once it's open.
  useEffect(() => {
    if (!enabled || collapsed !== false || brief || failed) return;
    let cancelled = false;
    apiRequest<Brief>("GET", "/api/assistant/brief").then((res) => {
      if (cancelled) return;
      if (res.ok) setBrief(res.data);
      else setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, collapsed, brief, failed]);

  // After opening from the icon, put keyboard focus on the close button.
  useEffect(() => {
    if (collapsed === false && focusClose.current) {
      focusClose.current = false;
      cardRef.current?.querySelector<HTMLButtonElement>(".daily-brief-close")?.focus();
    }
  }, [collapsed]);

  function setAndRemember(value: boolean) {
    setCollapsed(value);
    try {
      localStorage.setItem(COLLAPSED_KEY, value ? "1" : "0");
    } catch {}
  }

  if (collapsed === "init" || !enabled || failed) return null;

  if (collapsed) {
    return (
      <button
        type="button"
        className="daily-brief-pill mb-4"
        onClick={() => {
          focusClose.current = true;
          setAndRemember(false);
        }}
        aria-label="Show today's brief"
        aria-expanded={false}
        title="Show today's brief"
      >
        <i className="pi pi-sparkles" aria-hidden />
      </button>
    );
  }

  return (
    <section ref={cardRef} className="daily-brief mb-4" aria-label="Today's brief" aria-busy={!brief}>
      <header className="flex align-items-center gap-2 mb-2">
        <i className="pi pi-sparkles daily-brief-mark" aria-hidden />
        <span className="font-semibold">Today&apos;s brief</span>
        {brief && <small className="text-color-secondary">· {brief.date}</small>}
        <div className="ml-auto flex align-items-center gap-1">
          {brief && (
            <Button
              type="button"
              label="Ask more"
              icon="pi pi-comments"
              text
              size="small"
              onClick={() => askAssistant("Tell me more about today's brief. What should I do first?")}
            />
          )}
          <Button
            type="button"
            icon="pi pi-times"
            text
            rounded
            severity="secondary"
            size="small"
            className="daily-brief-close"
            aria-label="Hide today's brief"
            title="Hide today's brief"
            aria-expanded
            onClick={() => setAndRemember(true)}
          />
        </div>
      </header>

      {!brief ? (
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
