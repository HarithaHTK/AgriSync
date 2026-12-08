"use client";

import { Button } from "primereact/button";
import { Skeleton } from "primereact/skeleton";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { askAssistant, onAiLanguageChanged, onBriefsChanged } from "@/lib/assistant";
import { streamRequest } from "@/lib/sse";

/** What the closed brief's badge says next to its sparkle icon. */
const REOPEN_TEXT = "See what the AgriSync assistant thinks about this";

/**
 * An AI brief at the top of a page (dashboard, Market, Insights, Selling): a card that closes to a sparkle icon with a badge (remembered per browser
 * under `storageKey`) and opens again from it. The brief is loaded in the browser, and only while open, so it never
 * holds up the page or spends a Gemini call nobody reads. It streams in: parts show as soon as Gemini writes them.
 * Hidden when the assistant is off, the user turned AI briefs off (profile menu), or the brief fails before anything
 * arrives. The regenerate button asks for a new brief instead of the cached one (`?refresh=true`); if that fails, the
 * previous brief stays with a note.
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
  /** The backend endpoint, e.g. /api/assistant/brief (its streaming twin is `${path}/stream`). */
  path: string;
  /** What "Ask more" asks the assistant. */
  askQuestion: string;
  render: (brief: T) => ReactNode;
}) {
  // init: localStorage not read yet (render nothing, so there's no flash of the wrong state).
  const [collapsed, setCollapsed] = useState<boolean | "init">("init");
  const [enabled, setEnabled] = useState<boolean | null>(null);
  // The brief so far (while streaming, later fields are still empty) and whether it's finished.
  const [brief, setBrief] = useState<T | null>(null);
  const [complete, setComplete] = useState(false);
  const [failed, setFailed] = useState(false);
  // Bumped by the regenerate button to fetch again; refreshNext makes that one fetch ask for a new brief.
  const [generation, setGeneration] = useState(0);
  const refreshNext = useRef(false);
  // The brief shown before regenerating, put back if the new one fails before anything arrives.
  const previous = useRef<T | null>(null);
  const [reloadFailed, setReloadFailed] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  const focusClose = useRef(false);

  useEffect(() => {
    let saved = false;
    try {
      saved = localStorage.getItem(storageKey) === "1";
    } catch {}
    setCollapsed(saved);
  }, [storageKey]);

  // Should this user see briefs at all (assistant set up, briefs not turned off)? Decides whether the card or its
  // icon shows. The profile menu's switch changes it while the page is open.
  useEffect(() => {
    let cancelled = false;
    apiRequest<{ briefs: boolean }>("GET", "/api/assistant/status").then((res) => {
      if (!cancelled) setEnabled(res.ok && res.data.briefs);
    });
    const stop = onBriefsChanged((on) => setEnabled(on));
    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  // Fetch the brief only once it's open. Closing the card mid-stream stops reading (the backend still caches it).
  useEffect(() => {
    if (!enabled || collapsed !== false || complete || failed) return;
    const controller = new AbortController();
    let got = false;
    const refresh = refreshNext.current;
    refreshNext.current = false;
    streamRequest(
      "GET",
      `${path}/stream${refresh ? "?refresh=true" : ""}`,
      undefined,
      ({ event, data }) => {
        if (event !== "partial" && event !== "done") return;
        got = true;
        setBrief(data as T);
        if (event === "done") setComplete(true);
      },
      controller.signal,
    ).then((res) => {
      if (controller.signal.aborted) return;
      // Keep what arrived if the stream broke part way. If nothing did: put back the previous brief after a
      // regenerate, or hide the card on a first load.
      if (!res.ok && !got) {
        if (previous.current) {
          setBrief(previous.current);
          setComplete(true);
          setReloadFailed(true);
        } else setFailed(true);
      } else setComplete(true);
    });
    return () => controller.abort();
  }, [enabled, collapsed, complete, failed, path, generation]);

  // Another AI language picked in the profile menu: load the brief again (the server keeps one per language), without
  // forcing a new one.
  useEffect(
    () =>
      onAiLanguageChanged(() => {
        previous.current = null;
        setReloadFailed(false);
        setBrief(null);
        setComplete(false);
        setFailed(false);
        setGeneration((g) => g + 1);
      }),
    [],
  );

  function regenerate() {
    previous.current = brief;
    refreshNext.current = true;
    setReloadFailed(false);
    setBrief(null);
    setComplete(false);
    setFailed(false);
    setGeneration((g) => g + 1);
  }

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
        <span className="daily-brief-badge">{REOPEN_TEXT}</span>
      </button>
    );
  }

  return (
    <section ref={cardRef} className="daily-brief mb-4" aria-label={title} aria-busy={!complete}>
      <header className="flex align-items-center gap-2 mb-2">
        <i className="pi pi-sparkles daily-brief-mark" aria-hidden />
        <span className="font-semibold">{title}</span>
        {brief && (
          <small className="text-color-secondary">
            · {brief.date}
            {writtenAt(brief) && <span className="hidden sm:inline"> · written {writtenAt(brief)}</span>}
          </small>
        )}
        <div className="ml-auto flex align-items-center gap-1">
          {complete && brief && <Button type="button" label="Ask more" icon="pi pi-comments" text size="small" onClick={() => askAssistant(askQuestion)} />}
          <Button
            type="button"
            icon={`pi pi-refresh ${complete ? "" : "pi-spin"}`}
            text
            rounded
            severity="secondary"
            size="small"
            disabled={!complete}
            aria-label={complete ? `Write ${title.toLowerCase()} again` : `Writing ${title.toLowerCase()}`}
            tooltip={complete ? "Write this brief again" : undefined}
            tooltipOptions={{ position: "top" }}
            onClick={regenerate}
          />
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

      {reloadFailed && (
        <small className="daily-brief-reload-error" role="alert">
          Couldn&apos;t write a new brief. This is the earlier one. Try again in a moment.
        </small>
      )}
      {brief && hasHeadline(brief) ? (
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

/** When the brief was written, e.g. "10:42", from its generatedAt (all briefs have one). */
function writtenAt(brief: object): string | null {
  const at = (brief as { generatedAt?: unknown }).generatedAt;
  if (typeof at !== "string" || !at) return null;
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

/** A streamed brief is shown once its headline has started; before that, the skeleton stays. */
function hasHeadline(brief: object): boolean {
  return Boolean((brief as { headline?: unknown }).headline);
}
