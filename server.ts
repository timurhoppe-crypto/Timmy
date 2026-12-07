import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Content, ThinkingLevel } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = "gemini-4-hydrogen";

const TIMMY_SYSTEM_INSTRUCTION = `Du bist TIMMY, ein hochmoderner, intelligenter und hilfsbereiter KI-Assistent.
Antworte präzise, durchdacht, freundlich und gut strukturiert.
Passe dich immer der Sprache der jeweiligen Frage an (bei deutschen Fragen antworte auf Deutsch).
Verwende sauberes Markdown (Absätze, Aufzählungen, Codeblöcke mit Sprachkennzeichnung, Tabellen), wenn es die Übersichtlichkeit erhöht.
Erfinde niemals Fakten; wenn etwas unsicher ist, weise transparent darauf hin.`;

interface IncomingMessage {
  role: "user" | "assistant";
  content: string;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "GEMINI_API_KEY ist nicht gesetzt. Bitte konfiguriere den API-Schlüssel unter Settings > Secrets."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function formatErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const statusMatch = raw.match(/\b(400|401|403|404|429|500|503)\b/);
  const status = statusMatch ? Number(statusMatch[1]) : 500;

  if (raw.includes("GEMINI_API_KEY ist nicht gesetzt")) {
    return { status: 500, message: raw };
  }
  if (raw.includes("API_KEY_INVALID") || status === 401 || status === 403) {
    return {
      status: status === 403 ? 403 : 400,
      message:
        "Der Gemini API-Schlüssel ist ungültig oder hat keine Berechtigung. Bitte prüfe ihn in den Settings > Secrets.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || status === 429) {
    return {
      status: 429,
      message:
        "Das Anfrage-Limit (Rate Limit) der Gemini API wurde vorübergehend erreicht. Bitte versuche es gleich erneut.",
    };
  }
  if (raw.includes("NOT_FOUND") || status === 404) {
    return {
      status: 404,
      message: `Das KI-Modell (${MODEL_NAME}) konnte nicht erreicht werden.`,
    };
  }
  if (raw.includes("UNAVAILABLE") || status === 503) {
    return {
      status: 503,
      message:
        "Das Gemini-KI-Modell ist momentan stark ausgelastet. Bitte versuche es in einem kurzen Moment erneut.",
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message:
      "Bei der Kommunikation mit der Gemini API ist ein Fehler aufgetreten. Bitte versuche es erneut.",
  };
}

function isTransientError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return (
    raw.includes("503") ||
    raw.includes("UNAVAILABLE") ||
    raw.includes("429") ||
    raw.includes("RESOURCE_EXHAUSTED")
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildGeminiContents(messages: IncomingMessage[]): Content[] {
  const trimmed = messages
    .filter(
      (m) =>
        m &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.trim().length > 0
    )
    .slice(-40);

  const contents: Content[] = [];
  for (const msg of trimmed) {
    const role = msg.role === "assistant" ? "model" : "user";
    const last = contents[contents.length - 1];
    if (last && last.role === role && last.parts) {
      last.parts.push({ text: msg.content });
    } else {
      contents.push({
        role,
        parts: [{ text: msg.content }],
      });
    }
  }

  while (contents.length > 0 && contents[0].role !== "user") {
    contents.shift();
  }

  return contents;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/chat", async (req, res) => {
    const body = req.body as { messages?: IncomingMessage[] } | undefined;
    if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
      res.status(400).json({ error: "Bitte gib eine gültige Nachricht ein." });
      return;
    }

    const contents = buildGeminiContents(body.messages);
    if (contents.length === 0 || contents[contents.length - 1].role !== "user") {
      res.status(400).json({ error: "Die letzte Nachricht muss eine Nutzerfrage sein." });
      return;
    }

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();
    res.write(": connected\n\n");

    let clientAborted = false;
    res.on("close", () => {
      if (!res.writableEnded) {
        clientAborted = true;
      }
    });

    try {
      const ai = getGeminiClient();

      let stream: Awaited<ReturnType<typeof ai.models.generateContentStream>> | null = null;
      const maxRetries = 1;
      for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
        if (clientAborted) return;
        try {
          stream = await ai.models.generateContentStream({
            model: MODEL_NAME,
            contents,
            config: {
              systemInstruction: TIMMY_SYSTEM_INSTRUCTION,
              thinkingConfig: {
                thinkingLevel: ThinkingLevel.LOW,
              },
            },
          });
          break;
        } catch (attemptErr) {
          if (attempt < maxRetries && isTransientError(attemptErr) && !clientAborted) {
            await sleep(400);
            continue;
          }
          throw attemptErr;
        }
      }

      if (!stream) {
        throw new Error("Stream konnte nicht gestartet werden.");
      }

      for await (const chunk of stream) {
        if (clientAborted) {
          break;
        }
        const text = chunk.text;
        if (text) {
          res.write(`data: ${JSON.stringify({ type: "delta", text })}\n\n`);
        }
      }

      if (!clientAborted && !res.writableEnded) {
        res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
      }
    } catch (err) {
      const formatted = formatErrorMessage(err);
      console.error("[TIMMY /api/chat error]", err);

      if (!res.writableEnded) {
        res.write(
          `data: ${JSON.stringify({ type: "error", error: formatted.message })}\n\n`
        );
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build not found");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`TIMMY server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start TIMMY server:", err);
  process.exit(1);
});
