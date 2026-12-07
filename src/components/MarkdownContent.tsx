import { useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Copy } from "lucide-react";

interface MarkdownContentProps {
  content: string;
  isStreaming?: boolean;
}

function CodeBlock({
  language,
  code,
}: {
  language: string;
  code: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  return (
    <div className="my-3.5 overflow-hidden rounded-xl border border-indigo-400/20 bg-[#070B18] shadow-[0_8px_30px_rgba(2,6,23,0.55)]">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-slate-900/75 px-3.5 py-2">
        <span className="font-mono text-xs text-slate-400">
          {language || "code"}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 whitespace-nowrap shrink-0"
          aria-label="Code kopieren"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-blue-400" />
              <span>Kopiert</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Kopieren</span>
            </>
          )}
        </button>
      </div>
      <pre className="timmy-scroll overflow-x-auto p-3.5 font-mono text-[13px] leading-relaxed text-slate-100">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MarkdownContent({
  content,
  isStreaming = false,
}: MarkdownContentProps) {
  return (
    <div className="timmy-prose">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          pre({ children }) {
            return <>{children}</>;
          },
          code({ className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || "");
            const rawText = String(children ?? "").replace(/\n$/, "");
            const isBlock = Boolean(match) || rawText.includes("\n");

            if (isBlock) {
              return (
                <CodeBlock
                  language={match ? match[1] : ""}
                  code={rawText}
                />
              );
            }

            return (
              <code
                className="rounded-md border border-indigo-400/20 bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[0.86em] text-blue-200"
                {...props}
              >
                {children}
              </code>
            );
          },
          table({ children }: { children?: ReactNode }) {
            return (
              <div className="my-4 overflow-x-auto rounded-xl border border-white/10 bg-[#080C1B]">
                <table>{children}</table>
              </div>
            );
          },
          a({ href, children }) {
            return (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
      {isStreaming && <span className="timmy-cursor" aria-hidden="true" />}
    </div>
  );
}
