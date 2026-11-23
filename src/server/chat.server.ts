// Server-only chat helpers. Import dynamically from the /api/chat route handler.
import { createClient } from "@supabase/supabase-js";
import type { UIMessage } from "ai";
import type { Database, Json } from "@/integrations/supabase/types";

export const CHAT_MODEL_IDS = [
  "openai/gpt-6-astra",
  "google/gemini-3.8-flash",
  "openai/gpt-6.1-terra",
  "google/gemini-3.1-pro-preview",
] as const;
export type ChatModelId = (typeof CHAT_MODEL_IDS)[number];

export function isConnectedChatModel(id: string): id is ChatModelId {
  return (CHAT_MODEL_IDS as readonly string[]).includes(id);
}

/** Verifies the bearer token from the browser and returns an RLS client for that user. */
export async function userFromRequest(request: Request) {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Backend is not configured.");
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token || token.split(".").length !== 3) return null;
  const supabase = createClient<Database>(url, key, {
    global: {
      headers: { Authorization: `Bearer ${token}` },
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.auth.getClaims(token);
  const sub = data?.claims?.sub;
  if (error || !sub) return null;
  return { supabase, userId: sub };
}

type ContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
export type GatewayChatMessage =
  | { role: "system"; content: string }
  | { role: "assistant"; content: string }
  | { role: "user"; content: string | ContentPart[] };

const TEXT_TYPES = /^(text\/|application\/(json|xml|javascript|x-yaml|yaml|csv))/;

function decodeDataUrlText(url: string): string | null {
  const m = /^data:[^;,]*(;base64)?,(.*)$/s.exec(url);
  if (!m) return null;
  try {
    if (m[1]) {
      const bin = atob(m[2] ?? "");
      return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    }
    return decodeURIComponent(m[2] ?? "");
  } catch {
    return null;
  }
}

/** Converts stored UI message parts into gateway chat messages (text, images, text files). */
export function toGatewayMessages(rows: { role: string; parts: Json }[], allowImages: boolean): GatewayChatMessage[] {
  const out: GatewayChatMessage[] = [];
  for (const row of rows) {
    const parts = (Array.isArray(row.parts) ? row.parts : []) as UIMessage["parts"];
    if (row.role === "assistant") {
      const text = parts.map((p) => (p.type === "text" ? p.text : "")).join("");
      if (text.trim()) out.push({ role: "assistant", content: text });
      continue;
    }
    if (row.role !== "user") continue;
    const content: ContentPart[] = [];
    for (const p of parts) {
      if (p.type === "text" && p.text.trim()) content.push({ type: "text", text: p.text });
      if (p.type === "file") {
        if (p.mediaType.startsWith("image/") && allowImages) content.push({ type: "image_url", image_url: { url: p.url } });
        else if (TEXT_TYPES.test(p.mediaType)) {
          const text = decodeDataUrlText(p.url);
          if (text) content.push({ type: "text", text: `Attached file "${p.filename ?? "file"}":\n\n${text.slice(0, 60_000)}` });
        }
      }
    }
    if (content.length) out.push({ role: "user", content });
  }
  return out;
}

export const SYSTEM_PROMPT =
  "You are OMNIX, the assistant inside the OMNIX AI platform. Be accurate, clear and helpful. Use Markdown: headings for long answers, bullet lists, tables when useful and fenced code blocks with language tags for code. If you are unsure, say so instead of guessing.";

/** Streams text deltas from the selected connected model. */
export async function* streamModelText(model: ChatModelId, messages: GatewayChatMessage[], signal: AbortSignal) {
  const { streamChatCompletion } = await import("@lovable.dev/ai-gateway");
  const all = [{ role: "system" as const, content: SYSTEM_PROMPT }, ...messages];
  const stream =
    model === "openai/gpt-6-astra"
      ? await streamChatCompletion({ model: "openai/gpt-6-astra", messages: all }, { signal })
      : model === "openai/gpt-6.1-terra"
        ? await streamChatCompletion({ model: "openai/gpt-6.1-terra", messages: all }, { signal })
        : model === "google/gemini-3.8-flash"
          ? await streamChatCompletion({ model: "google/gemini-3.8-flash", messages: all }, { signal })
          : await streamChatCompletion({ model: "google/gemini-3.1-pro-preview", messages: all }, { signal });
  for await (const event of stream) {
    if ("error" in event && event.error) {
      const err: unknown = event.error;
      const msg = typeof err === "object" && err !== null && "message" in err && typeof err.message === "string" ? err.message : "The AI provider returned an error.";
      throw new Error(msg);
    }
    if (!("choices" in event)) continue;
    const delta = event.choices?.[0]?.delta?.content;
    if (typeof delta === "string" && delta) yield delta;
  }
}
