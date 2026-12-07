import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  ArrowDown,
  Menu,
  PanelLeft,
  Plus,
  SendHorizontal,
  Square,
} from "lucide-react";
import type { ChatMessageItem, Conversation } from "./types/chat";
import { ChatSidebar } from "./components/ChatSidebar";
import { ChatMessage } from "./components/ChatMessage";
import { TimmyEmblem } from "./components/TimmyEmblem";

const STORAGE_KEY = "timmy_conversations_v1";

function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function deriveTitle(text: string): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= 44) return cleaned;
  return `${cleaned.slice(0, 44).trimEnd()}…`;
}

function loadConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Conversation[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((c) => c && typeof c.id === "string" && Array.isArray(c.messages))
      .map((c) => ({
        ...c,
        messages: c.messages.map((m) => ({
          ...m,
          isStreaming: false,
        })),
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export default function App() {
  const [conversations, setConversations] = useState<Conversation[]>(() =>
    loadConversations()
  );
  const [activeId, setActiveId] = useState<string | null>(() => {
    const loaded = loadConversations();
    return loaded.length > 0 ? loaded[0].id : null;
  });
  const [input, setInput] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const shouldAutoScrollRef = useRef(true);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId]
  );

  const messages = activeConversation?.messages ?? [];

  useEffect(() => {
    try {
      const serializable = conversations.map((c) => ({
        ...c,
        messages: c.messages.map((m) => ({
          ...m,
          isStreaming: false,
        })),
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
    } catch {
      // Ignore storage quota errors
    }
  }, [conversations]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [input]);

  const scrollToBottom = (behavior: ScrollBehavior = "smooth") => {
    const container = scrollContainerRef.current;
    if (!container) return;
    container.scrollTo({
      top: container.scrollHeight,
      behavior,
    });
  };

  useEffect(() => {
    if (shouldAutoScrollRef.current) {
      scrollToBottom("auto");
    }
  }, [messages]);

  const handleScroll = () => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    const isNearBottom = distanceFromBottom < 120;
    shouldAutoScrollRef.current = isNearBottom;
    setShowScrollBottom(distanceFromBottom > 220);
  };

  const stopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  };

  const handleNewChat = () => {
    stopGeneration();
    setIsGenerating(false);
    setActiveId(null);
    setInput("");
    shouldAutoScrollRef.current = true;
    setTimeout(() => textareaRef.current?.focus(), 20);
  };

  const handleSelectConversation = (id: string) => {
    if (id === activeId) return;
    stopGeneration();
    setIsGenerating(false);
    setActiveId(id);
    shouldAutoScrollRef.current = true;
  };

  const handleDeleteConversation = (id: string) => {
    if (id === activeId) {
      stopGeneration();
      setIsGenerating(false);
    }
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (id === activeId) {
        setActiveId(next.length > 0 ? next[0].id : null);
      }
      return next;
    });
  };

  const handleClearAll = () => {
    stopGeneration();
    setIsGenerating(false);
    setConversations([]);
    setActiveId(null);
  };

  const streamAssistantReply = async (
    targetConversationId: string,
    assistantMessageId: string,
    historyForApi: Array<{ role: "user" | "assistant"; content: string }>
  ) => {
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsGenerating(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: historyForApi }),
        signal: controller.signal,
      });

      if (!response.ok) {
        let errorMessage = `Serverfehler (${response.status})`;
        try {
          const errJson = (await response.json()) as { error?: string };
          if (errJson?.error) {
            errorMessage = errJson.error;
          }
        } catch {
          // Keep status message
        }
        throw new Error(errorMessage);
      }

      if (!response.body) {
        throw new Error("Keine Stream-Antwort vom Server erhalten.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = "";
      let accumulatedText = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        sseBuffer += decoder.decode(value, { stream: true });
        const events = sseBuffer.split("\n\n");
        sseBuffer = events.pop() ?? "";

        for (const eventChunk of events) {
          const lines = eventChunk.split("\n");
          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const payloadRaw = line.slice(6).trim();
            if (!payloadRaw) continue;

            let payload: {
              type?: string;
              text?: string;
              error?: string;
            };
            try {
              payload = JSON.parse(payloadRaw) as {
                type?: string;
                text?: string;
                error?: string;
              };
            } catch {
              continue;
            }

            if (payload.type === "delta" && payload.text) {
              accumulatedText += payload.text;
              const currentText = accumulatedText;
              setConversations((prev) =>
                prev.map((conv) =>
                  conv.id === targetConversationId
                    ? {
                        ...conv,
                        updatedAt: Date.now(),
                        messages: conv.messages.map((m) =>
                          m.id === assistantMessageId
                            ? { ...m, content: currentText, isStreaming: true }
                            : m
                        ),
                      }
                    : conv
                )
              );
            } else if (payload.type === "error") {
              throw new Error(
                payload.error || "Fehler beim Generieren der Antwort."
              );
            }
          }
        }
      }

      setConversations((prev) =>
        prev.map((conv) =>
          conv.id === targetConversationId
            ? {
                ...conv,
                updatedAt: Date.now(),
                messages: conv.messages.map((m) =>
                  m.id === assistantMessageId
                    ? {
                        ...m,
                        isStreaming: false,
                        error:
                          accumulatedText.trim().length === 0
                            ? "Die KI hat eine leere Antwort zurückgegeben."
                            : undefined,
                      }
                    : m
                ),
              }
            : conv
        )
      );
    } catch (err) {
      const isAbort =
        err instanceof DOMException && err.name === "AbortError";

      if (isAbort) {
        setConversations((prev) =>
          prev.map((conv) =>
            conv.id === targetConversationId
              ? {
                  ...conv,
                  messages: conv.messages
                    .map((m) =>
                      m.id === assistantMessageId
                        ? { ...m, isStreaming: false }
                        : m
                    )
                    .filter(
                      (m) =>
                        m.id !== assistantMessageId ||
                        m.content.trim().length > 0
                    ),
                }
              : conv
          )
        );
      } else {
        const messageText =
          err instanceof Error
            ? err.message
            : "Verbindung zur Gemini API fehlgeschlagen.";
        setConversations((prev) =>
          prev.map((conv) =>
            conv.id === targetConversationId
              ? {
                  ...conv,
                  updatedAt: Date.now(),
                  messages: conv.messages.map((m) =>
                    m.id === assistantMessageId
                      ? {
                          ...m,
                          isStreaming: false,
                          error: messageText,
                        }
                      : m
                  ),
                }
              : conv
          )
        );
      }
    } finally {
      abortControllerRef.current = null;
      setIsGenerating(false);
    }
  };

  const sendQuestion = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isGenerating) return;

    const now = Date.now();
    const userMessage: ChatMessageItem = {
      id: createId(),
      role: "user",
      content: trimmed,
      createdAt: now,
    };
    const assistantMessageId = createId();
    const assistantPlaceholder: ChatMessageItem = {
      id: assistantMessageId,
      role: "assistant",
      content: "",
      createdAt: now,
      isStreaming: true,
    };

    shouldAutoScrollRef.current = true;
    setInput("");

    let targetConvId = activeId;
    let historyForApi: Array<{ role: "user" | "assistant"; content: string }>;

    if (!targetConvId || !activeConversation) {
      targetConvId = createId();
      const newConv: Conversation = {
        id: targetConvId,
        title: deriveTitle(trimmed),
        messages: [userMessage, assistantPlaceholder],
        createdAt: now,
        updatedAt: now,
      };
      setConversations((prev) => [newConv, ...prev]);
      setActiveId(targetConvId);
      historyForApi = [{ role: "user", content: trimmed }];
    } else {
      const priorMessages = activeConversation.messages
        .filter((m) => !m.error && m.content.trim().length > 0)
        .map((m) => ({ role: m.role, content: m.content }));

      historyForApi = [...priorMessages, { role: "user", content: trimmed }];

      setConversations((prev) => {
        const updated = prev.map((conv) => {
          if (conv.id !== targetConvId) return conv;
          const isFirstUserMsg = conv.messages.length === 0;
          return {
            ...conv,
            title: isFirstUserMsg ? deriveTitle(trimmed) : conv.title,
            updatedAt: now,
            messages: [...conv.messages, userMessage, assistantPlaceholder],
          };
        });
        return [...updated].sort((a, b) => b.updatedAt - a.updatedAt);
      });
    }

    await streamAssistantReply(targetConvId, assistantMessageId, historyForApi);
  };

  const handleRetryLast = async () => {
    if (!activeConversation || isGenerating) return;
    const msgs = activeConversation.messages;
    if (msgs.length === 0) return;

    const lastMsg = msgs[msgs.length - 1];
    if (lastMsg.role !== "assistant") return;

    const remaining = msgs.slice(0, -1);
    const historyForApi = remaining
      .filter((m) => !m.error && m.content.trim().length > 0)
      .map((m) => ({ role: m.role, content: m.content }));

    if (
      historyForApi.length === 0 ||
      historyForApi[historyForApi.length - 1].role !== "user"
    ) {
      return;
    }

    const newAssistantId = createId();
    const newAssistantPlaceholder: ChatMessageItem = {
      id: newAssistantId,
      role: "assistant",
      content: "",
      createdAt: Date.now(),
      isStreaming: true,
    };

    shouldAutoScrollRef.current = true;
    setConversations((prev) =>
      prev.map((conv) =>
        conv.id === activeConversation.id
          ? {
              ...conv,
              updatedAt: Date.now(),
              messages: [...remaining, newAssistantPlaceholder],
            }
          : conv
      )
    );

    await streamAssistantReply(
      activeConversation.id,
      newAssistantId,
      historyForApi
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void sendQuestion(input);
    }
  };

  const lastAssistantId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === "assistant") return messages[i].id;
    }
    return null;
  }, [messages]);

  return (
    <div className="relative flex h-[100dvh] w-full overflow-hidden bg-[#050711] text-slate-100">
      {/* Ambient futuristic blue & violet glow canvas */}
      <div
        className="pointer-events-none fixed inset-0 overflow-hidden"
        aria-hidden="true"
      >
        <div className="timmy-grid-bg absolute inset-0 opacity-60" />
        <div className="absolute -top-40 left-[15%] h-[420px] w-[420px] rounded-full bg-blue-600/18 blur-[120px]" />
        <div className="absolute top-[22%] -right-32 h-[460px] w-[460px] rounded-full bg-violet-600/18 blur-[130px]" />
        <div className="absolute -bottom-36 left-[38%] h-[360px] w-[520px] rounded-full bg-indigo-600/14 blur-[120px]" />
      </div>

      {/* Sidebar (desktop & mobile drawer) */}
      <ChatSidebar
        conversations={conversations}
        activeId={activeId}
        mobileOpen={mobileSidebarOpen}
        desktopOpen={desktopSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onSelectConversation={handleSelectConversation}
        onNewChat={handleNewChat}
        onDeleteConversation={handleDeleteConversation}
        onClearAll={handleClearAll}
      />

      {/* Main chat viewport */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Compact Top Header */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-white/10 bg-[#050711]/75 px-3 sm:px-6 backdrop-blur-xl">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="lg:hidden inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              aria-label="Chatverlauf öffnen"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => setDesktopSidebarOpen((prev) => !prev)}
              className="hidden lg:inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              aria-label={
                desktopSidebarOpen
                  ? "Seitenleiste ausblenden"
                  : "Seitenleiste einblenden"
              }
              title={
                desktopSidebarOpen
                  ? "Seitenleiste ausblenden"
                  : "Seitenleiste einblenden"
              }
            >
              <PanelLeft className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2.5 min-w-0">
              <TimmyEmblem size="sm" active={isGenerating} />
              <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
                TIMMY
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-blue-400/30 bg-blue-500/10 px-3.5 py-2 text-xs sm:text-sm font-medium text-blue-100 shadow-[0_0_20px_-8px_rgba(59,130,246,0.6)] transition-all hover:border-violet-400/50 hover:bg-violet-500/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>Neuer Chat</span>
            </button>
          </div>
        </header>

        {/* Scrollable Chat Thread */}
        <main
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="timmy-scroll relative flex-1 overflow-y-auto"
        >
          {messages.length === 0 ? (
            <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center px-5 py-10 text-center">
              <div className="mb-5">
                <TimmyEmblem size="lg" />
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
                Hallo, ich bin{" "}
                <span className="bg-gradient-to-r from-blue-400 via-indigo-300 to-violet-400 bg-clip-text text-transparent">
                  TIMMY
                </span>
                .
              </h1>
              <p className="mt-3 max-w-lg text-sm sm:text-base leading-relaxed text-slate-300/90">
                Stelle mir jede beliebige Frage — zu Wissen, Technik, Code,
                Texten oder Ideen. Deine Fragen erscheinen rechts, meine
                Antworten direkt darunter auf der linken Seite.
              </p>
            </div>
          ) : (
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
              {messages.map((message) => (
                <ChatMessage
                  key={message.id}
                  message={message}
                  isLastAssistant={message.id === lastAssistantId}
                  isGenerating={isGenerating}
                  onRetry={
                    message.id === lastAssistantId ? handleRetryLast : undefined
                  }
                />
              ))}
            </div>
          )}

          {showScrollBottom && messages.length > 0 && (
            <div className="sticky bottom-4 flex justify-center pointer-events-none">
              <button
                type="button"
                onClick={() => {
                  shouldAutoScrollRef.current = true;
                  scrollToBottom("smooth");
                }}
                className="pointer-events-auto inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full border border-blue-400/35 bg-[#0B1126]/90 text-blue-200 shadow-[0_6px_24px_rgba(37,99,235,0.45)] backdrop-blur-md transition-transform hover:scale-105 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                aria-label="Nach unten scrollen"
              >
                <ArrowDown className="h-4 w-4" />
              </button>
            </div>
          )}
        </main>

        {/* Bottom Prompt Composer */}
        <footer className="shrink-0 bg-gradient-to-t from-[#050711] via-[#050711]/95 to-transparent px-3 pb-3 pt-2 sm:px-6 sm:pb-5">
          <form
            onSubmit={handleSubmit}
            className="mx-auto w-full max-w-3xl"
          >
            <div className="flex items-end gap-2 sm:gap-3 rounded-2xl border border-indigo-400/25 bg-[#0A0F23]/90 p-2 sm:p-2.5 shadow-[0_0_36px_-12px_rgba(59,130,246,0.45),0_0_24px_-14px_rgba(139,92,246,0.5)] backdrop-blur-xl transition-all duration-200 focus-within:border-violet-400/60 focus-within:shadow-[0_0_40px_-10px_rgba(59,130,246,0.6),0_0_32px_-10px_rgba(139,92,246,0.65)]">
              <label htmlFor="timmy-question-input" className="sr-only">
                Frage an TIMMY eingeben
              </label>
              <textarea
                id="timmy-question-input"
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Stelle TIMMY eine beliebige Frage…"
                className="timmy-scroll max-h-[168px] min-h-[44px] flex-1 resize-none bg-transparent px-2.5 py-2.5 text-[15px] leading-relaxed text-slate-100 placeholder:text-slate-400/75 focus:outline-none"
              />

              {isGenerating ? (
                <button
                  type="button"
                  onClick={stopGeneration}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-rose-400/40 bg-rose-500/20 px-4 py-2.5 text-sm font-semibold text-rose-100 transition-all hover:bg-rose-500/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 whitespace-nowrap"
                >
                  <Square className="h-4 w-4 fill-current" />
                  <span>Stopp</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={input.trim().length === 0}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-4 sm:px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_-4px_rgba(79,70,229,0.75)] transition-all hover:from-blue-500 hover:to-violet-500 hover:shadow-[0_0_28px_-2px_rgba(124,58,237,0.85)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 whitespace-nowrap"
                >
                  <span>Senden</span>
                  <SendHorizontal className="h-4 w-4 shrink-0" />
                </button>
              )}
            </div>
          </form>
        </footer>
      </div>
    </div>
  );
}
