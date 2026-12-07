import { useState } from "react";
import { AlertCircle, Check, Copy, RotateCcw } from "lucide-react";
import type { ChatMessageItem } from "../types/chat";
import { TimmyEmblem } from "./TimmyEmblem";
import { MarkdownContent } from "./MarkdownContent";

interface ChatMessageProps {
  message: ChatMessageItem;
  isLastAssistant: boolean;
  isGenerating: boolean;
  onRetry?: () => void;
}

function formatTime(ts: number): string {
  return new Intl.DateTimeFormat("de-DE", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ts));
}

export function ChatMessage({
  message,
  isLastAssistant,
  isGenerating,
  onRetry,
}: ChatMessageProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  if (message.role === "user") {
    return (
      <div className="flex w-full justify-end">
        <div className="flex max-w-[88%] flex-col items-end sm:max-w-[76%]">
          <div className="rounded-2xl rounded-tr-sm border border-blue-400/30 bg-gradient-to-br from-blue-600/28 via-indigo-600/24 to-violet-600/28 px-4 py-3 text-[15px] leading-relaxed text-slate-50 shadow-[0_8px_32px_-8px_rgba(59,130,246,0.42),0_0_20px_-8px_rgba(139,92,246,0.38)] backdrop-blur-sm">
            <p className="whitespace-pre-wrap break-words">{message.content}</p>
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 px-1 text-[11px] text-slate-400/80 tabular-nums">
            <span>Du</span>
            <span aria-hidden="true">·</span>
            <span>{formatTime(message.createdAt)}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex w-full justify-start">
      <div className="flex w-full max-w-full items-start gap-3 sm:max-w-[90%] sm:gap-4">
        <TimmyEmblem size="md" active={Boolean(message.isStreaming)} />

        <div className="min-w-0 flex-1 pt-0.5">
          <div className="mb-1.5 flex items-center gap-2 text-xs text-slate-400">
            <span className="font-display font-semibold tracking-wide text-blue-300">
              TIMMY
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums text-[11px] text-slate-400/80">
              {formatTime(message.createdAt)}
            </span>
          </div>

          {message.error ? (
            <div className="rounded-2xl rounded-tl-sm border border-rose-500/35 bg-rose-950/30 px-4 py-3.5 text-sm text-rose-100 shadow-[0_0_24px_-8px_rgba(244,63,94,0.3)]">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <div className="space-y-2.5">
                  <p className="leading-relaxed">{message.error}</p>
                  {onRetry && (
                    <button
                      type="button"
                      onClick={onRetry}
                      disabled={isGenerating}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3.5 py-2 text-xs font-medium text-rose-100 transition-colors hover:bg-rose-500/25 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Erneut versuchen</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : message.isStreaming && !message.content ? (
            <div className="rounded-2xl rounded-tl-sm border border-violet-400/20 bg-[#0A1024]/75 px-4 py-3.5 shadow-[0_0_24px_-8px_rgba(124,58,237,0.3)]">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="h-2 w-2 rounded-full bg-blue-400 animate-bounce [animation-delay:-0.25s]" />
                  <span className="h-2 w-2 rounded-full bg-indigo-400 animate-bounce [animation-delay:-0.12s]" />
                  <span className="h-2 w-2 rounded-full bg-violet-400 animate-bounce" />
                </div>
                <span className="text-sm text-slate-300">
                  Timmy denkt nach…
                </span>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl rounded-tl-sm border border-white/10 bg-[#0A1024]/75 px-4 py-3.5 shadow-[0_8px_32px_-12px_rgba(15,23,42,0.8),0_0_24px_-12px_rgba(139,92,246,0.28)] backdrop-blur-sm">
              <MarkdownContent
                content={message.content}
                isStreaming={Boolean(message.isStreaming)}
              />
            </div>
          )}

          {!message.isStreaming && !message.error && message.content && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyMessage}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-400 transition-colors hover:bg-white/5 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-blue-400" />
                    <span className="text-blue-300">Kopiert</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Kopieren</span>
                  </>
                )}
              </button>

              {isLastAssistant && onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  disabled={isGenerating}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-400 transition-colors hover:bg-white/5 hover:text-slate-100 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Neu generieren</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
