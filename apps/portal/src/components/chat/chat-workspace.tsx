"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { InputSwitch } from "primereact/inputswitch";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { type FormEvent, type KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import { MarkdownLite } from "@/components/assistant/markdown-lite";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import { apiRequest } from "@/lib/api";
import { MAX_MESSAGE_CHARS } from "@/lib/assistant";
import { type Chat, type ChatDataSource, CHAT_SUGGESTIONS, type ChatList, type ChatMessage, CHATS_API, type ChatSummary, type ChatTurn, LIMIT_TEXT, usage } from "@/lib/chat";
import { streamRequest } from "@/lib/sse";

/** Below this width the chat list floats over the chat instead of sitting beside it. */
const NARROW = "(max-width: 767px)";
const DRAWER_KEY = "agrisync.chat.drawer.collapsed";
const isNarrow = () => typeof window !== "undefined" && window.matchMedia(NARROW).matches;

const summaryOf = ({ messages: _messages, ...summary }: Chat): ChatSummary => summary;

/**
 * The AI chat page, like Gemini: the open chat, with replies streamed as they're written, and the user's saved chats
 * (at most `maxChats`, kept on the server so they can carry on later) and the chat's settings in a drawer on the right.
 * It works like the main menu: open by default, collapsing to a rail of icons (chats, settings) with the button on its
 * edge, remembered per browser. On small screens the open drawer floats over the chat and starts collapsed. Each chat has a token
 * limit; when it's reached the chat says so and takes no more messages. `/chat` opens the most recent chat, or an
 * empty one whose first message creates it.
 */
export function ChatWorkspace({ basePath, chatId }: { basePath: string; chatId?: string }) {
  const router = useRouter();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  // Why chat is unavailable: Gemini isn't set up, or an admin turned AI chat off (Manage AI).
  const [offByAdmin, setOffByAdmin] = useState(false);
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
  // The drawer shows the chat list or the open chat's settings (which data tabs it may read).
  const [view, setView] = useState<"chats" | "settings">("chats");
  // Tabs turned off before the first message, on a page with no chat yet: sent when the chat is created.
  const [pendingOff, setPendingOff] = useState<string[]>([]);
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

  // Open unless the user collapsed it before (remembered per browser, like the main menu). Small screens start
  // collapsed, since the open drawer covers the chat there.
  useEffect(() => {
    let collapsed = false;
    try {
      collapsed = localStorage.getItem(DRAWER_KEY) === "1";
    } catch {}
    if (collapsed || isNarrow()) setListOpen(false);
  }, []);

  /** Opens or collapses the drawer; on md+ the choice is remembered. */
  const setDrawerOpen = useCallback((open: boolean) => {
    setListOpen(open);
    if (isNarrow()) return;
    try {
      localStorage.setItem(DRAWER_KEY, open ? "0" : "1");
    } catch {}
  }, []);

  // Is AI chat available (set up, and not turned off by an admin)? Then load the chat list.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const status = await apiRequest<{ enabled: boolean; chat?: boolean; configured?: boolean }>("GET", "/api/assistant/status");
      if (cancelled) return;
      const on = status.ok && (status.data.chat ?? status.data.enabled);
      setOffByAdmin(status.ok && !on && status.data.configured === true);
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

  // Whether the view follows new messages: true while the user is at the bottom, false once they scroll up to read.
  const stickRef = useRef(true);
  const threadRef = useRef<HTMLDivElement>(null);
  const [scrollPos, setScrollPos] = useState({ long: false, atBottom: true });

  /** Reads where the messages are scrolled to, for the scroll button and for following new text. */
  const measure = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    stickRef.current = atBottom;
    const long = el.scrollHeight > el.clientHeight + 200;
    setScrollPos((p) => (p.long === long && p.atBottom === atBottom ? p : { long, atBottom }));
  }, []);

  const scrollTo = useCallback((where: "top" | "bottom", smooth = true) => {
    const el = listRef.current;
    if (!el) return;
    const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ top: where === "top" ? 0 : el.scrollHeight, behavior: smooth && !reduce ? "smooth" : "auto" });
  }, []);

  // Keep the newest message in view, unless the user has scrolled up to read.
  useEffect(() => {
    if (stickRef.current) scrollTo("bottom");
  }, [chat?.messages.length, busy, scrollTo]);

  // Opening a chat starts at its newest message.
  useEffect(() => {
    stickRef.current = true;
    requestAnimationFrame(() => {
      scrollTo("bottom", false);
      measure();
    });
  }, [chat?.id, loading, scrollTo, measure]);

  // A reply streaming in grows the thread: follow it if at the bottom, and keep the scroll button up to date.
  useEffect(() => {
    const thread = threadRef.current;
    if (!thread || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (stickRef.current) scrollTo("bottom", false);
      measure();
    });
    observer.observe(thread);
    return () => observer.disconnect();
  }, [scrollTo, measure]);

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
    const res = await apiRequest<Chat>("POST", CHATS_API, { disabledSources: pendingOff });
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
    // Sending jumps to the bottom and follows the reply.
    stickRef.current = true;

    // The first message on an empty page starts a chat.
    let current = chatRef.current;
    if (!current) {
      const created = await apiRequest<Chat>("POST", CHATS_API, { disabledSources: pendingOff });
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

  /** Turns data tabs on or off for the open chat, at once; flips back if saving fails. No chat yet: kept for its creation. */
  async function setOff(next: string[]) {
    const current = chatRef.current;
    if (!current) {
      setPendingOff(next);
      return;
    }
    const before = current.disabledSources;
    const id = current.id;
    setChat((c) => (c && c.id === id ? { ...c, disabledSources: next } : c));
    const res = await apiRequest<ChatSummary>("PATCH", `${CHATS_API}/${id}`, { disabledSources: next });
    if (!res.ok) {
      setChat((c) => (c && c.id === id ? { ...c, disabledSources: before } : c));
      setError(res.errors.join(" "));
    }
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
        <div className="chat-notice">
          {offByAdmin
            ? "AI chat has been turned off by an administrator. Your saved chats are kept and come back when it's on again."
            : "The AI assistant isn't set up on this server."}
        </div>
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
  const dataSources = list?.dataSources ?? [];
  const off = chat ? chat.disabledSources : pendingOff;
  // Off for this chat, or for every AI (MCP server page), which a chat can't override.
  const offCount = dataSources.filter((d) => d.blocked || off.includes(d.key)).length;
  const openOn = (v: "chats" | "settings") => {
    setView(v);
    setDrawerOpen(true);
  };
  const openSettings = () => openOn("settings");
  const toggleDrawer = () => setDrawerOpen(!listOpen);
  const newChatButton = (
    <DrawerViewButton
      icon="pi-plus"
      label="New chat"
      disabled={atMax || creating}
      title={atMax ? `You have ${list?.maxChats ?? 5} chats. Delete one to start a new chat.` : "New chat"}
      onClick={() => void newChat()}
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
          {offCount > 0 && (
            <button type="button" className="chat-access-pill" onClick={openSettings} title="Choose which data this chat can use">
              <i className="pi pi-lock" aria-hidden />
              <span>
                {offCount} of {dataSources.length} tabs off
              </span>
            </button>
          )}
        </header>

        <div className="chat-messages-wrap">
          <div ref={listRef} className="chat-messages" aria-live="polite" onScroll={measure}>
            <div ref={threadRef} className="chat-thread flex flex-column gap-3">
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
          {scrollPos.long && (
            <button
              type="button"
              className="chat-scroll-btn"
              onClick={() => scrollTo(scrollPos.atBottom ? "top" : "bottom")}
              aria-label={scrollPos.atBottom ? "Scroll to top" : "Scroll to bottom"}
              title={scrollPos.atBottom ? "Scroll to top" : "Scroll to bottom"}
            >
              <i className={`pi ${scrollPos.atBottom ? "pi-arrow-up" : "pi-arrow-down"}`} aria-hidden />
            </button>
          )}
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

      <aside id="chat-drawer" className={`chat-drawer ${listOpen ? "chat-drawer-open" : ""}`} aria-label="Chats and settings">
        {/* Like the main menu's collapse button, on the drawer's inner (left) edge. */}
        <button
          type="button"
          className="chat-drawer-toggle"
          onClick={toggleDrawer}
          aria-label={listOpen ? "Collapse chats" : "Expand chats"}
          aria-expanded={listOpen}
          title={listOpen ? "Collapse" : "Expand"}
        >
          <i className={`pi ${listOpen ? "pi-angle-double-right" : "pi-angle-double-left"}`} aria-hidden />
        </button>

        {listOpen ? (
          <>
            <div className="chat-drawer-backdrop" aria-hidden onClick={() => setDrawerOpen(false)} />
            <div className="chat-drawer-panel flex flex-column">
              <div className="chat-drawer-head flex align-items-center gap-1">
                <span className="font-semibold flex-1">{view === "settings" ? "Chat settings" : "Your chats"}</span>
                {newChatButton}
                <DrawerViewButton icon="pi-history" label="Your chats" active={view === "chats"} onClick={() => setView("chats")} />
                <DrawerViewButton icon="pi-cog" label="Chat settings" active={view === "settings"} onClick={() => setView("settings")} />
              </div>
              {view === "settings" ? (
                <ChatSettings
              sources={dataSources}
              off={off}
              chatTitle={chat?.title}
              loaded={list !== null}
              mcpHref={basePath.replace(/\/chat$/, "/mcp")}
              onChange={(next) => void setOff(next)}
            />
              ) : (
                sessions
              )}
            </div>
          </>
        ) : (
          // Collapsed: a rail of icons, like the main menu's; each opens the drawer on its view.
          <nav className="chat-rail flex flex-column align-items-center gap-1" aria-label="Chat drawer">
            {newChatButton}
            <DrawerViewButton icon="pi-history" label="Your chats" active={false} onClick={() => openOn("chats")} />
            <DrawerViewButton icon="pi-cog" label="Chat settings" active={false} badge={offCount > 0} onClick={() => openOn("settings")} />
          </nav>
        )}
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

/** An icon button in the chat drawer (its head, or the collapsed rail) that shows one of its views. */
function DrawerViewButton({
  icon,
  label,
  active,
  badge,
  disabled,
  title,
  onClick,
}: {
  icon: string;
  label: string;
  /** For view buttons: whether that view is showing. Leave out for actions (e.g. New chat). */
  active?: boolean;
  badge?: boolean;
  disabled?: boolean;
  /** Tooltip, when it should say more than the label (e.g. why it's disabled). */
  title?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`chat-drawer-icon ${active ? "chat-drawer-icon-active" : ""}`}
      aria-label={label}
      aria-pressed={active}
      title={title ?? label}
      disabled={disabled}
      onClick={onClick}
    >
      <i className={`pi ${icon}`} aria-hidden />
      {badge && <span className="chat-drawer-icon-badge" aria-hidden />}
    </button>
  );
}

/**
 * The open chat's settings: one switch per data tab, deciding which of the user's data (through the insights / MCP
 * tools) this chat may read. Changes save at once and apply from the next message. Tabs turned off for every AI on
 * the MCP server page are locked off here, with a link to change them there.
 */
function ChatSettings({
  sources,
  off,
  chatTitle,
  loaded,
  mcpHref,
  onChange,
}: {
  sources: ChatDataSource[];
  off: string[];
  chatTitle?: string;
  loaded: boolean;
  mcpHref: string;
  onChange: (off: string[]) => void;
}) {
  if (!loaded) return <small className="text-color-secondary">Loading…</small>;
  if (!sources.length) {
    return <p className="chat-settings-note m-0">Admins have no data tools: the chat answers from general knowledge.</p>;
  }
  // "All" means the tabs this chat can decide on: blocked ones stay off whatever it says.
  const open = sources.filter((s) => !s.blocked);
  const allOn = open.every((s) => !off.includes(s.key));
  const allOff = open.every((s) => off.includes(s.key));
  const blockedCount = sources.length - open.length;
  return (
    <div className="flex flex-column gap-2 overflow-y-auto">
      <div>
        <div className="font-medium">Data this chat can use</div>
        <small className="text-color-secondary">
          {chatTitle ? <>For “{chatTitle}”. </> : "For your next chat. "}
          The assistant reads only the tabs you leave on.
        </small>
      </div>
      <div className="flex gap-3">
        <button type="button" className="chat-settings-link" disabled={allOn || !open.length} onClick={() => onChange(off.filter((k) => !open.some((s) => s.key === k)))}>
          Turn all on
        </button>
        <button type="button" className="chat-settings-link" disabled={allOff || !open.length} onClick={() => onChange([...new Set([...off, ...open.map((s) => s.key)])])}>
          Turn all off
        </button>
      </div>
      <ul className="list-none m-0 p-0 flex flex-column">
        {sources.map((s) => {
          const on = !s.blocked && !off.includes(s.key);
          const id = `chat-source-${s.key}`;
          return (
            <li key={s.key} className={`chat-source flex align-items-start gap-3 ${s.blocked ? "chat-source-blocked" : ""}`}>
              <label htmlFor={id} className={`flex-1 min-w-0 ${s.blocked ? "" : "cursor-pointer"}`}>
                <span className="block font-medium">{s.label}</span>
                <small className="block text-color-secondary">{s.description}</small>
                {s.blocked && (
                  <small className="chat-source-lock">
                    <i className="pi pi-lock" aria-hidden /> Off for all AI ·{" "}
                    <Link href={mcpHref}>change in MCP server settings</Link>
                  </small>
                )}
              </label>
              <InputSwitch
                inputId={id}
                checked={on}
                disabled={s.blocked}
                onChange={(e) => onChange(e.value ? off.filter((k) => k !== s.key) : [...off, s.key])}
              />
            </li>
          );
        })}
      </ul>
      {blockedCount > 0 && (
        <small className="chat-settings-note">
          {blockedCount === 1 ? "One tab is" : `${blockedCount} tabs are`} off for every AI in your{" "}
          <Link href={mcpHref}>MCP server settings</Link>, so no chat can read {blockedCount === 1 ? "it" : "them"}.
        </small>
      )}
      <small className="chat-settings-note">General answers still work with everything off. Changes apply from your next message.</small>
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
