import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UIMessage } from "ai";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type Conversation = Tables<"conversations">;

export const threadsKey = ["conversations"] as const;

export function useThreads() {
  return useQuery({
    queryKey: threadsKey,
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const { data, error } = await supabase
        .from("conversations")
        .select("*")
        .eq("user_id", u.user!.id)
        .order("updated_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data;
    },
  });
}

export function threadMessagesKey(id: string) {
  return ["chat-messages", id] as const;
}

/** Loads a thread's saved messages as AI SDK UI messages (oldest first). */
export async function loadThreadMessages(id: string): Promise<UIMessage[]> {
  const { data, error } = await supabase
    .from("chat_messages")
    .select("id, client_id, role, parts, created_at")
    .eq("conversation_id", id)
    .order("created_at", { ascending: true })
    .limit(500);
  if (error) throw error;
  return data
    .filter((r) => r.role === "user" || r.role === "assistant")
    .map((r) => ({
      id: r.client_id ?? r.id,
      role: r.role === "user" ? ("user" as const) : ("assistant" as const),
      parts: (Array.isArray(r.parts) ? r.parts : []) as UIMessage["parts"],
    }));
}

export async function createThread(modelId?: string) {
  const { data: u } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("conversations")
    .insert({ user_id: u.user!.id, title: "New chat", ...(modelId ? { model_id: modelId } : {}) })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export function useRenameThread() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, title }: { id: string; title: string }) => {
      const { error } = await supabase.from("conversations").update({ title: title.trim().slice(0, 80) || "Untitled chat" }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: threadsKey }),
  });
}

export function useDeleteThread() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error: mErr } = await supabase.from("chat_messages").delete().eq("conversation_id", id);
      if (mErr) throw mErr;
      const { error } = await supabase.from("conversations").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: threadsKey }),
  });
}

/** First message typed on the "new chat" screen, handed to the new thread page once. */
const PENDING_KEY = "omnix-pending-chat";
export type PendingMessage = { threadId: string; text: string; files: { type: "file"; mediaType: string; filename?: string; url: string }[] };
export function setPendingMessage(p: PendingMessage) {
  sessionStorage.setItem(PENDING_KEY, JSON.stringify(p));
}
export function takePendingMessage(threadId: string): PendingMessage | null {
  const raw = sessionStorage.getItem(PENDING_KEY);
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as PendingMessage;
    if (p.threadId !== threadId) return null;
    sessionStorage.removeItem(PENDING_KEY);
    return p;
  } catch {
    sessionStorage.removeItem(PENDING_KEY);
    return null;
  }
}
