"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { type FormEvent, type KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import { MarkdownLite } from "@/components/assistant/markdown-lite";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import { apiRequest } from "@/lib/api";
import { MAX_MESSAGE_CHARS } from "@/lib/assistant";
import { type Chat, CHAT_SUGGESTIONS, type ChatList, type ChatMessage, CHATS_API, type ChatSummary, type ChatTurn, LIMIT_TEXT, usage } from "@/lib/chat";
import { streamRequest } from "@/lib/sse";

/** Below this width the chat list floats over the chat instead of sitting beside it. */
const NARROW = "(max-width: 767px)";
const isNarrow = () => typeof window !== "undefined" && window.matchMedia(NARROW).matches;

const summaryOf = ({ messages: _messages, ...summary }: Chat): ChatSummary => summary;

/**
 * The AI chat page, like Gemini: the open chat, with replies streamed as they're written, and the user's saved chats
 * (at most `maxChats`, kept on the server so they can carry on later) in a drawer on the right. The drawer starts open
 * beside the chat; the header button closes and opens it. On small screens it floats over the chat and starts closed. Each chat has a token
 * limit; when it's reached the chat says so and takes no more messages. `/chat` opens the most recent chat, or an
 * empty one whose first message creates it.
 */
export function ChatWorkspace({ basePath, chatId }: { basePath: string; chatId?: string }) {
  const router = useRouter();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [list, setList] = useState<ChatList | null>(null);
  const [chat, setChat] = useState<Chat | null>(null);
  const [loading, setLoading] = useState(Boolean(chatId));
  const [notFound, setNotFound] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(true);
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const [deleting, setDeleting] = useState<ChatSummary | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // The open chat, for callbacks that outlive a render.
  const chatRef = useRef<Chat | null>(null);
  chatRef.current = chat;

  const reloadList = useCallback(async () => {
    const res = await apiRequest<ChatList>("GET", CHATS_API);
    if (res.ok) setList(res.data);
    return res.ok ? res.data : null;
  }, []);

  // Small screens: the drawer would cover the chat, so start with it closed.
  useEffect(() => {
    if (isNarrow()) setListOpen(false);
  }, []);

  // Is the assistant set up? Then load the chat list.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const status = await apiRequest<{ enabled: boolean }>("GET", "/api/assistant/status");
      if (cancelled) return;
      const on = status.ok && status.data.enabled;
      setEnabled(on);
      if (on) await reloadList();
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadList]);

  // Open the chat in the URL (unless it's already open, e.g. just created), or the most recent one on /chat.
  useEffect(() => {
    if (!enabled) return;
    if (!chatId) {
      if (!list) return;
      if (list.chats.length && !chatRef.current) router.replace(`${basePath}/${list.chats[0].id}`);
      else setLoading(false);
      return;
    }
    if (chatRef.current?.id === chatId) return;
    abortRef.current?.abort();
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    setError(null);
    if (isNarrow()) setListOpen(false);
    (async () => {
      const res = await apiRequest<Chat>("GET", `${CHATS_API}/${chatId}`);
      if (cancelled) return;
      setLoading(false);
      if (res.ok) setChat(res.data);
      else {
        setChat(null);
        setNotFound(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, chatId, list, basePath, router]);

  // Keep the newest message in view.
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [chat?.messages.length, draft, busy]);

  // Stop a reply that's still streaming when leaving the page (the server keeps what was written).
  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    if (!loading && !chat?.limitReached) inputRef.current?.focus();
  }, [loading, chat?.id, chat?.limitReached]);

  const atMax = list ? list.chats.length >= list.maxChats : false;

  async function newChat() {
    if (atMax || creating) return;
    setCreating(true);
    setError(null);
    const res = await apiRequest<Chat>("POST", CHATS_API, {});
    setCreating(false);
    if (!res.ok) {
      setError(res.errors.join(" "));
      return;
    }
    abortRef.current?.abort();
    setChat(res.data);
    if (isNarrow()) setListOpen(false);
    void reloadList();
    router.push(`${basePath}/${res.data.id}`);
  }

  async function send(text: string) {
    const question = text.trim().slice(0, MAX_MESSAGE_CHARS);
    if (!question || busy || chatRef.current?.limitReached) return;
    setError(null);
    setBusy(true);
    setInput("");

    // The first message on an empty page starts a chat.
    let current = chatRef.current;
    if (!current) {
      const created = await apiRequest<Chat>("POST", CHATS_API, {});
      if (!created.ok) {
        setBusy(false);
        setInput(question);
        setError(created.errors.join(" "));
        return;
      }
      current = created.data;
      setChat(current);
      chatRef.current = current;
      // Update the URL without navigating: /chat and /chat/<id> are different pages, and moving between them would
      // remount this one and cut the reply off.
      window.history.replaceState(null, "", `${basePath}/${current.id}`);
    }

    const id = current.id;
    const asked: ChatMessage = { id: `local-${Date.now()}`, role: "user", text: question, toolsUsed: [], createdAt: new Date().toISOString() };
    setChat((c) => (c && c.id === id ? { ...c, messages: [...c.messages, asked] } : c));
    setDraft(null);
    setChecking(false);
    const controller = new AbortController();
    abortRef.current = controller;
    let streamed = "";
    let turn: ChatTurn | null = null;
    const res = await streamRequest(
      "POST",
      `${CHATS_API}/${id}/messages/stream`,
      { text: question },
      ({ event, data }) => {
        if (event === "delta") {
          streamed += (data as { text: string }).text;
          setDraft(streamed);
        } else if (event === "tool") setChecking(true);
        else if (event === "done") turn = data as ChatTurn;
      },
      controller.signal,
    );
    if (abortRef.current === controller) abortRef.current = null;
    setBusy(false);
    setDraft(null);
    setChecking(false);
    // Switched chats or left: the server saved what it had; the chat reloads when opened again.
    if (controller.signal.aborted) return;

    const done = turn as ChatTurn | null;
    if (done) {
      const reply: ChatMessage = { id: `local-${Date.now()}-r`, role: "model", text: done.reply, toolsUsed: done.toolsUsed, createdAt: new Date().toISOString() };
      setChat((c) =>
        c && c.id === id
          ? { ...c, messages: [...c.messages, reply], tokensUsed: done.tokensUsed, tokenLimit: done.tokenLimit, limitReached: done.limitReached }
          : c,
      );
    } else {
      // Failed or cut off: show what the server kept (a failed turn isn't saved), and offer the question again.
      const fresh = await apiRequest<Chat>("GET", `${CHATS_API}/${id}`);
      if (fresh.ok) setChat(fresh.data);
      const answered = fresh.ok && fresh.data.messages.at(-1)?.role === "model";
      if (!answered && !(fresh.ok && fresh.data.limitReached)) setInput(question);
      setError(res.ok ? "The assistant didn't answer. Please try again." : res.errors.join(" "));
    }
    void reloadList();
  }

  async function saveRename() {
    if (!renaming) return;
    const title = renaming.title.trim();
    setRenaming(null);
    if (!title) return;
    const res = await apiRequest<ChatSummary>("PATCH", `${CHATS_API}/${renaming.id}`, { title });
    if (!res.ok) {
      setError(res.errors.join(" "));
      return;
    }
    setChat((c) => (c && c.id === renaming.id ? { ...c, title: res.data.title } : c));
    void reloadList();
  }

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

  if (enabled === false) {
    return (
      <div className="p-3 md:p-5">
        <div className="chat-notice">The AI assistant isn&apos;t set up on this server.</div>
      </div>
    );
  }

  // The open chat's latest numbers (the list may be a turn behind).
  const chats = (list?.chats ?? []).map((c) => (chat && c.id === chat.id ? summaryOf(chat) : c));
  const sessions = (
    <ChatList
      chats={chats}
      max={list?.maxChats ?? 5}
      activeId={chat?.id}
      basePath={basePath}
      atMax={atMax}
      creating={creating}
      renaming={renaming}
      onNew={() => void newChat()}
      onRename={setRenaming}
      onSaveRename={() => void saveRename()}
      onDelete={setDeleting}
    />
  );
  const used = chat ? usage(chat) : 0;
  const messages = chat?.messages ?? [];
  const closed = Boolean(chat?.limitReached);

  return (
    <div className="chat-page">
      <section className="chat-main flex flex-column" aria-label="Chat">
        <header className="chat-head flex align-items-center gap-2">
          <span className="assistant-mark" aria-hidden>
            <i className="pi pi-sparkles" />
          </span>
          <h1 className="chat-title flex-1 min-w-0">{chat?.title ?? "AI chat"}</h1>
          {chat && (
            <div
              className={`chat-usage ${used >= 0.8 ? "chat-usage-high" : ""}`}
              title={`${chat.tokensUsed.toLocaleString()} of ${chat.tokenLimit.toLocaleString()} tokens used`}
              role="meter"
              aria-label="Chat length"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(used * 100)}
            >
              <span className="chat-usage-bar">
                <span style={{ width: `${Math.max(used * 100, used > 0 ? 2 : 0)}%` }} />
              </span>
              <small>{Math.round(used * 100)}% used</small>
            </div>
          )}
          <Button
            type="button"
            icon={listOpen ? "pi pi-angle-double-right" : "pi pi-history"}
            text
            rounded
            severity="secondary"
            aria-label={listOpen ? "Hide your chats" : "Show your chats"}
            aria-expanded={listOpen}
            aria-controls="chat-sessions"
            tooltip={listOpen ? "Hide your chats" : "Your chats"}
            tooltipOptions={{ position: "left" }}
            onClick={() => setListOpen((o) => !o)}
          />
        </header>

        <div ref={listRef} className="chat-messages flex-1" aria-live="polite">
          <div className="chat-thread flex flex-column gap-3">
            {loading && <p className="text-color-secondary m-0">Loading chat…</p>}
            {notFound && (
              <div className="chat-notice">
                This chat doesn&apos;t exist anymore. <Link href={basePath}>Open your chats</Link>
              </div>
            )}
            {!loading && !notFound && messages.length === 0 && !busy && (
              <div className="chat-empty">
                <h2>How can I help today?</h2>
                <p className="text-color-secondary">
                  Ask about farming, the market or your business. I can read your own AgriSync data, and you can come back
                  to this chat any time.
                </p>
                <div className="flex flex-wrap gap-2 justify-content-center">
                  {CHAT_SUGGESTIONS.map((s) => (
                    <button key={s} type="button" className="assistant-chip" onClick={() => void send(s)} disabled={atMax && !chat}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m) => (
              <div key={m.id} className={`assistant-bubble chat-bubble ${m.role === "user" ? "assistant-bubble-user" : "assistant-bubble-model"}`}>
                {m.role === "user" ? m.text : <MarkdownLite text={m.text} />}
              </div>
            ))}
            {draft !== null && (
              <div className="assistant-bubble chat-bubble assistant-bubble-model">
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
            {closed && (
              <div className="chat-limit" role="status">
                <i className="pi pi-info-circle" aria-hidden />
                <span className="flex-1">{LIMIT_TEXT}</span>
                <Button
                  type="button"
                  label="New chat"
                  icon="pi pi-plus"
                  size="small"
                  disabled={atMax || creating}
                  tooltip={atMax ? "Delete a chat to start a new one" : undefined}
                  tooltipOptions={{ showOnDisabled: true, position: "top" }}
                  onClick={() => void newChat()}
                />
              </div>
            )}
          </div>
        </div>

        <div className="chat-composer">
          {error && (
            <div className="assistant-error chat-error" role="alert">
              {error}
            </div>
          )}
          <form onSubmit={onSubmit} className="chat-input flex align-items-end gap-2">
            <InputTextarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              rows={1}
              autoResize
              maxLength={MAX_MESSAGE_CHARS}
              disabled={closed || notFound || (atMax && !chat)}
              placeholder={closed ? "This chat has reached its maximum length" : atMax && !chat ? "Delete a chat to start a new one" : "Message the AgriSync assistant…"}
              aria-label="Message the assistant"
              className="flex-1"
            />
            <Button type="submit" icon="pi pi-send" rounded aria-label="Send" disabled={busy || closed || notFound || !input.trim()} />
          </form>
          <small className="chat-footnote">AI answers can be wrong. Check important numbers in Insights.</small>
        </div>
      </section>

      {listOpen && <div className="chat-sessions-backdrop md:hidden" aria-hidden onClick={() => setListOpen(false)} />}
      <aside id="chat-sessions" className={`chat-sessions ${listOpen ? "chat-sessions-open" : ""}`} aria-label="Your chats" aria-hidden={!listOpen} inert={!listOpen}>
        <div className="chat-sessions-inner flex flex-column">
          <div className="chat-sessions-head flex align-items-center">
            <span className="font-semibold flex-1">Your chats</span>
            <Button type="button" icon="pi pi-times" text rounded severity="secondary" size="small" aria-label="Close your chats" onClick={() => setListOpen(false)} />
          </div>
          {sessions}
        </div>
      </aside>

      {deleting && (
        <ConfirmDeleteDialog
          header="Delete chat"
          endpoint={`${CHATS_API}/${deleting.id}`}
          summary={[{ label: "Chat", value: deleting.title }]}
          note="Its messages are deleted too. This can't be undone."
          onClose={() => setDeleting(null)}
          onDeleted={async () => {
            const gone = deleting.id;
            setDeleting(null);
            const fresh = await reloadList();
            if (chat?.id === gone) {
              abortRef.current?.abort();
              setChat(null);
              chatRef.current = null;
              const next = fresh?.chats[0];
              router.replace(next ? `${basePath}/${next.id}` : basePath);
            }
          }}
        >
          Delete <strong>{deleting.title}</strong>?
        </ConfirmDeleteDialog>
      )}
    </div>
  );
}

function ChatList({
  chats,
  max,
  activeId,
  basePath,
  atMax,
  creating,
  renaming,
  onNew,
  onRename,
  onSaveRename,
  onDelete,
}: {
  chats: ChatSummary[];
  max: number;
  activeId?: string;
  basePath: string;
  atMax: boolean;
  creating: boolean;
  renaming: { id: string; title: string } | null;
  onNew: () => void;
  onRename: (r: { id: string; title: string } | null) => void;
  onSaveRename: () => void;
  onDelete: (c: ChatSummary) => void;
}) {
  return (
    <div className="flex flex-column gap-2 h-full">
      <Button
        type="button"
        label="New chat"
        icon="pi pi-plus"
        outlined
        className="w-full"
        loading={creating}
        disabled={atMax}
        onClick={onNew}
      />
      <small className="chat-count">
        {chats.length} of {max} chats
      </small>
      {atMax && <small className="chat-max-note">You have {max} chats. Delete one to start a new chat.</small>}
      <ul className="list-none m-0 p-0 flex flex-column gap-1 overflow-y-auto">
        {chats.map((c) => (
          <li key={c.id} className={`chat-session ${c.id === activeId ? "chat-session-active" : ""}`}>
            {renaming?.id === c.id ? (
              <form
                className="flex-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  onSaveRename();
                }}
              >
                <InputText
                  autoFocus
                  value={renaming.title}
                  maxLength={80}
                  aria-label="Chat name"
                  className="w-full p-inputtext-sm"
                  onChange={(e) => onRename({ id: c.id, title: e.target.value })}
                  onBlur={onSaveRename}
                  onKeyDown={(e) => e.key === "Escape" && onRename(null)}
                />
              </form>
            ) : (
              <>
                <Link href={`${basePath}/${c.id}`} className="chat-session-link" aria-current={c.id === activeId ? "page" : undefined}>
                  <span className="chat-session-title">{c.title}</span>
                  {c.limitReached && <small className="chat-session-full">Full</small>}
                </Link>
                <button type="button" className="chat-session-action" aria-label={`Rename ${c.title}`} title="Rename" onClick={() => onRename({ id: c.id, title: c.title })}>
                  <i className="pi pi-pencil" aria-hidden />
                </button>
                <button type="button" className="chat-session-action" aria-label={`Delete ${c.title}`} title="Delete" onClick={() => onDelete(c)}>
                  <i className="pi pi-trash" aria-hidden />
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
