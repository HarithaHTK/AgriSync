"use client";

import { Button } from "primereact/button";
import { Skeleton } from "primereact/skeleton";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { askAssistant } from "@/lib/assistant";

/** What the closed brief's speech bubble says next to its sparkle icon. */
const REOPEN_TEXT = "See what the AgriSync assistant thinks about this";

/**
 * An AI brief at the top of a page (dashboard, Market, Insights, Selling): a card that closes to a sparkle icon with a speech bubble (remembered per browser
 * under `storageKey`) and opens again from it. The brief is loaded in the browser, and only while open, so it never
 * holds up the page or spends a Gemini call nobody reads. Hidden when the assistant is off or the brief fails.
 */
export function BriefCard<T extends { date: string }>({
  title,
  storageKey,
  path,
  askQuestion,
  render,
}: {
  /** e.g. "Today's brief". */
  title: string;
  storageKey: string;
  /** The backend endpoint, e.g. /api/assistant/brief. */
  path: string;
  /** What "Ask more" asks the assistant. */
  askQuestion: string;
  render: (brief: T) => ReactNode;
}) {
  // init: localStorage not read yet (render nothing, so there's no flash of the wrong state).
  const [collapsed, setCollapsed] = useState<boolean | "init">("init");
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [brief, setBrief] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  const focusClose = useRef(false);

  useEffect(() => {
    let saved = false;
    try {
      saved = localStorage.getItem(storageKey) === "1";
    } catch {}
    setCollapsed(saved);
  }, [storageKey]);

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
    apiRequest<T>("GET", path).then((res) => {
      if (cancelled) return;
      if (res.ok) setBrief(res.data);
      else setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, collapsed, brief, failed, path]);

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
      localStorage.setItem(storageKey, value ? "1" : "0");
    } catch {}
  }

  if (collapsed === "init" || !enabled || failed) return null;

  if (collapsed) {
    return (
      <button
        type="button"
        className="daily-brief-reopen mb-4"
        onClick={() => {
          focusClose.current = true;
          setAndRemember(false);
        }}
        aria-expanded={false}
        title={`Show ${title.toLowerCase()}`}
      >
        <span className="daily-brief-pill" aria-hidden>
          <i className="pi pi-sparkles" />
        </span>
        <span className="daily-brief-bubble">
          <span className="daily-brief-bubble-text">{REOPEN_TEXT}</span>
          {/* The tail, curving down to the icon so the bubble reads as the icon speaking. */}
          <svg className="daily-brief-bubble-tail" width="18" height="13" viewBox="0 0 18 13" aria-hidden>
            <path className="fill" d="M17 0 Q11 8 1 12 Q7 6 6 0 Z" />
            <path className="stroke" d="M17 0 Q11 8 1 12 Q7 6 6 0" />
          </svg>
        </span>
      </button>
    );
  }

  return (
    <section ref={cardRef} className="daily-brief mb-4" aria-label={title} aria-busy={!brief}>
      <header className="flex align-items-center gap-2 mb-2">
        <i className="pi pi-sparkles daily-brief-mark" aria-hidden />
        <span className="font-semibold">{title}</span>
        {brief && <small className="text-color-secondary">· {brief.date}</small>}
        <div className="ml-auto flex align-items-center gap-1">
          {brief && <Button type="button" label="Ask more" icon="pi pi-comments" text size="small" onClick={() => askAssistant(askQuestion)} />}
          <Button
            type="button"
            icon="pi pi-times"
            text
            rounded
            severity="secondary"
            size="small"
            className="daily-brief-close"
            aria-label={`Hide ${title.toLowerCase()}`}
            title={`Hide ${title.toLowerCase()}`}
            aria-expanded
            onClick={() => setAndRemember(true)}
          />
        </div>
      </header>

      {brief ? (
        render(brief)
      ) : (
        <div className="flex flex-column gap-2">
          <Skeleton height="1.4rem" width="70%" />
          <Skeleton height="1rem" />
          <Skeleton height="1rem" />
          <Skeleton height="1rem" width="85%" />
        </div>
      )}
    </section>
  );
}

/** One labelled column of a brief: icon, label and a sentence or two. */
export function BriefItem({ icon, label, children }: { icon: string; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-2 align-items-start">
      <i className={`${icon} daily-brief-icon`} aria-hidden />
      <div>
        <div className="font-semibold mb-1">{label}</div>
        <div className="text-color-secondary line-height-3">{children}</div>
      </div>
    </div>
  );
}
