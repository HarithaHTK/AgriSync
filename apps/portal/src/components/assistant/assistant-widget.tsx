"use client";

import { usePathname } from "next/navigation";
import { Button } from "primereact/button";
import { InputTextarea } from "primereact/inputtextarea";
import { type FormEvent, type KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import {
  type AssistantChatResponse,
  type AssistantMessage,
  dismissHi,
  loadChat,
  markGreeted,
  MAX_MESSAGE_CHARS,
  MAX_MESSAGES,
  onAskAssistant,
  saveChat,
  suggestionsFor,
  wasGreeted,
  wasHiDismissed,
} from "@/lib/assistant";
import { streamRequest } from "@/lib/sse";
import type { User } from "@/lib/types";
import { MarkdownLite } from "./markdown-lite";
import { SpeechTail } from "./speech-tail";

/**
 * The AgriSync assistant (Gemini): a floating button on every signed-in page that opens a chat panel. It knows which
 * page is open (the path goes with each message) and reads the user's own insights to answer. Replies stream in as
 * they're written. After signing in it
 * greets the user once and offers help. While the chat is closed, a "Hi" speech bubble by the button says it's there
 * (until closed, for this tab's sign-in). Renders nothing when the backend has no Gemini configuration.
 */
export function AssistantWidget({ user, pageLabel }: { user: User; pageLabel?: string }) {
  const pathname = usePathname();
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  // The reply being streamed (null until its first words arrive), and whether the assistant is reading data.
  const [draft, setDraft] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The "Hi" bubble by the button: hidden until we know it wasn't closed (no flash on reload).
  const [hiDismissed, setHiDismissed] = useState(true);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // The latest values for callbacks that outlive a render (the "ask" event, the greeting).
  const state = useRef({ messages, busy, pathname });
  state.current = { messages, busy, pathname };

  const update = useCallback(
    (next: AssistantMessage[]) => {
      setMessages(next);
      saveChat(user.id, next);
    },
    [user.id],
  );

  // Available? Then restore this tab's conversation, and greet once after signing in.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const status = await apiRequest<{ enabled: boolean }>("GET", "/api/assistant/status");
      if (cancelled || !status.ok || !status.data.enabled) return;
      setEnabled(true);
      setHiDismissed(wasHiDismissed(user.id));
      const saved = loadChat(user.id);
      setMessages(saved);
      if (wasGreeted(user.id)) return;
      markGreeted(user.id);
      const res = await apiRequest<{ greeting: string }>("POST", "/api/assistant/greeting", { path: state.current.pathname });
      if (cancelled || !res.ok) return;
      update([...loadChat(user.id), { role: "model", text: res.data.greeting }]);
      setOpen(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [user.id, update]);

  // Keep the newest message in view.
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy, open, draft]);

  // Stop a reply that's still streaming when the widget goes away (e.g. signing out).
  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const send = useCallback(
    async (text: string) => {
      const question = text.trim().slice(0, MAX_MESSAGE_CHARS);
      if (!question || state.current.busy) return;
      setError(null);
      const history = [...state.current.messages, { role: "user" as const, text: question }];
      update(history);
      setInput("");
      setBusy(true);
      setChecking(false);
      const controller = new AbortController();
      abortRef.current = controller;
      // Gemini conversations start with the user: leave out a leading greeting.
      const recent = history.slice(-MAX_MESSAGES);
      const firstUser = recent.findIndex((m) => m.role === "user");
      let streamed = "";
      let reply: string | null = null;
      const res = await streamRequest(
        "POST",
        "/api/assistant/chat/stream",
        { messages: recent.slice(firstUser), path: state.current.pathname },
        ({ event, data }) => {
          if (event === "delta") {
            streamed += (data as { text: string }).text;
            setDraft(streamed);
          } else if (event === "tool") setChecking(true);
          else if (event === "done") reply = (data as AssistantChatResponse).reply;
        },
        controller.signal,
      );
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(false);
      setDraft(null);
      setChecking(false);
      // Stopped on purpose (new conversation, or the widget closed): nothing to keep.
      if (controller.signal.aborted) return;
      const answer = reply ?? streamed.trim();
      if (answer) {
        // A reply cut off part way is kept, with the error under it.
        update([...history, { role: "model", text: answer }]);
        if (!res.ok) setError(res.errors.join(" "));
      } else {
        // Take the question back so it can be sent again.
        update(history.slice(0, -1));
        setInput(question);
        setError(res.ok ? "The assistant didn't answer. Please try again." : res.errors.join(" "));
      }
    },
    [update],
  );

  // "Ask more" from the dashboard's daily brief (or anywhere else).
  useEffect(
    () =>
      onAskAssistant((question) => {
        setOpen(true);
        void send(question);
      }),
    [send],
  );

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void send(input);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(input);
    }
  }

  if (!enabled) return null;
  const suggestions = messages.some((m) => m.role === "user") ? [] : suggestionsFor(pathname);

  return (
    <>
      {open && (
        <section className="assistant-panel flex flex-column" role="dialog" aria-label="AgriSync assistant">
          <header className="assistant-header flex align-items-center gap-2">
            <span className="assistant-mark" aria-hidden>
              <i className="pi pi-sparkles" />
            </span>
            <div className="flex flex-column flex-1 min-w-0">
              <span className="font-semibold">AgriSync assistant</span>
              <small className="text-color-secondary white-space-nowrap overflow-hidden text-overflow-ellipsis">
                {pageLabel ? `Looking at: ${pageLabel}` : "Ask about your business"}
              </small>
            </div>
            <Button
              type="button"
              icon="pi pi-refresh"
              text
              rounded
              severity="secondary"
              aria-label="New conversation"
              title="New conversation"
              disabled={messages.length === 0}
              onClick={() => {
                abortRef.current?.abort();
                update([]);
                setError(null);
              }}
            />
            <Button
              type="button"
              icon="pi pi-times"
              text
              rounded
              severity="secondary"
              aria-label="Close assistant"
              onClick={() => setOpen(false)}
            />
          </header>

          <div ref={listRef} className="assistant-messages flex-1 flex flex-column gap-2" aria-live="polite">
            {messages.length === 0 && (
              <p className="text-color-secondary m-0">
                Hi {user.firstName}! Ask me about your stock, orders, the market or the weather. I can see which page
                you&apos;re on.
              </p>
            )}
            {messages.map((m, i) => (
              <div key={i} className={`assistant-bubble ${m.role === "user" ? "assistant-bubble-user" : "assistant-bubble-model"}`}>
                {m.role === "user" ? m.text : <MarkdownLite text={m.text} />}
              </div>
            ))}
            {draft !== null && (
              <div className="assistant-bubble assistant-bubble-model">
                <MarkdownLite text={draft} />
              </div>
            )}
            {busy && draft === null && (
              <div className="assistant-bubble assistant-bubble-model assistant-typing" aria-label={checking ? "Checking your data" : "Thinking"}>
                <span />
                <span />
                <span />
                {checking && <small className="assistant-typing-label">Checking your data…</small>}
              </div>
            )}
            {suggestions.length > 0 && !busy && (
              <div className="flex flex-wrap gap-2 mt-1">
                {suggestions.map((s) => (
                  <button key={s} type="button" className="assistant-chip" onClick={() => void send(s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          {error && (
            <div className="assistant-error" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={onSubmit} className="assistant-input flex align-items-end gap-2">
            <InputTextarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              rows={1}
              autoResize
              maxLength={MAX_MESSAGE_CHARS}
              placeholder="Ask anything…"
              aria-label="Message the assistant"
              className="flex-1"
            />
            <Button type="submit" icon="pi pi-send" rounded aria-label="Send" disabled={busy || !input.trim()} />
          </form>
          <small className="assistant-footnote">AI answers can be wrong. Check important numbers in Insights.</small>
        </section>
      )}

      {!open && !hiDismissed && (
        <div className="assistant-hi">
          <button type="button" className="assistant-hi-text" onClick={() => setOpen(true)}>
            Hi {user.firstName}! 👋 Ask me anything
          </button>
          <button
            type="button"
            className="assistant-hi-close"
            aria-label="Hide this hint"
            title="Hide"
            onClick={() => {
              dismissHi(user.id);
              setHiDismissed(true);
            }}
          >
            <i className="pi pi-times" aria-hidden />
          </button>
          <SpeechTail className="assistant-hi-tail" flip />
        </div>
      )}

      <button
        type="button"
        className="assistant-fab"
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close assistant" : "Open assistant"}
        aria-expanded={open}
        title="AgriSync assistant"
      >
        <i className={`pi ${open ? "pi-times" : "pi-sparkles"}`} aria-hidden />
      </button>
    </>
  );
}
