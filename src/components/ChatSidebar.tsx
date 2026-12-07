import { useState } from "react";
import { MessageSquare, Plus, Trash2, X } from "lucide-react";
import type { Conversation } from "../types/chat";
import { TimmyEmblem } from "./TimmyEmblem";

interface ChatSidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  mobileOpen: boolean;
  desktopOpen: boolean;
  onCloseMobile: () => void;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: string) => void;
  onClearAll: () => void;
}

function formatDateLabel(ts: number): string {
  const now = new Date();
  const date = new Date(ts);
  const sameDay =
    now.getFullYear() === date.getFullYear() &&
    now.getMonth() === date.getMonth() &&
    now.getDate() === date.getDate();

  if (sameDay) {
    return new Intl.DateTimeFormat("de-DE", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  }
  return new Intl.DateTimeFormat("de-DE", {
    day: "2-digit",
    month: "2-digit",
  }).format(date);
}

export function ChatSidebar({
  conversations,
  activeId,
  mobileOpen,
  desktopOpen,
  onCloseMobile,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
  onClearAll,
}: ChatSidebarProps) {
  const [confirmClear, setConfirmClear] = useState(false);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#070A17]/95 border-r border-white/10 backdrop-blur-xl">
      <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <TimmyEmblem size="sm" />
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            TIMMY
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          aria-label="Seitenleiste schließen"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="p-3.5">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-blue-400/35 bg-gradient-to-r from-blue-600/25 via-indigo-600/25 to-violet-600/25 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_-8px_rgba(59,130,246,0.55)] transition-all hover:border-violet-400/55 hover:from-blue-600/35 hover:to-violet-600/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 whitespace-nowrap"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>Neuer Chat</span>
        </button>
      </div>

      <div className="px-4 pb-2">
        <p className="text-xs font-medium text-slate-400">Chatverlauf</p>
      </div>

      <nav
        className="timmy-scroll flex-1 overflow-y-auto px-2.5 pb-3 space-y-1"
        aria-label="Gespeicherte Chats"
      >
        {conversations.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs leading-relaxed text-slate-400/80">
            Noch keine Unterhaltungen gespeichert. Stelle rechts im Feld deine
            erste Frage.
          </div>
        ) : (
          conversations.map((conv) => {
            const isActive = conv.id === activeId;
            return (
              <div
                key={conv.id}
                className={`group flex items-center gap-1 rounded-xl border transition-colors ${
                  isActive
                    ? "border-blue-400/35 bg-gradient-to-r from-blue-500/18 to-violet-500/18 text-white shadow-[0_0_20px_-10px_rgba(99,102,241,0.6)]"
                    : "border-transparent text-slate-300 hover:border-white/10 hover:bg-white/[0.04] hover:text-white"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectConversation(conv.id);
                    onCloseMobile();
                  }}
                  className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 px-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 rounded-xl"
                >
                  <MessageSquare
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? "text-blue-400" : "text-slate-500"
                    }`}
                  />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {conv.title}
                  </span>
                  <span className="shrink-0 text-[11px] tabular-nums text-slate-400/80">
                    {formatDateLabel(conv.updatedAt)}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteConversation(conv.id);
                  }}
                  className="inline-flex min-h-[44px] min-w-[44px] lg:min-h-[36px] lg:min-w-[36px] shrink-0 items-center justify-center rounded-lg text-slate-400 opacity-100 lg:opacity-0 transition-opacity hover:bg-rose-500/15 hover:text-rose-300 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                  aria-label={`Chat "${conv.title}" löschen`}
                  title="Chat löschen"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })
        )}
      </nav>

      {conversations.length > 0 && (
        <div className="border-t border-white/10 p-3">
          {confirmClear ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                }}
                className="flex-1 min-h-[40px] rounded-lg border border-rose-500/40 bg-rose-500/20 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/30 transition-colors"
              >
                Alles löschen
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="flex-1 min-h-[40px] rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/10 transition-colors"
              >
                Abbrechen
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-400 transition-colors hover:bg-white/5 hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Gesamten Verlauf löschen</span>
            </button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      {desktopOpen && (
        <aside className="hidden lg:block w-[276px] shrink-0 h-full">
          {sidebarContent}
        </aside>
      )}

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[min(85vw,300px)] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
