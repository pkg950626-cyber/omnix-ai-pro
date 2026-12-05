import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import type { Json } from "@/integrations/supabase/types";

const bodySchema = z.object({
  threadId: z.string().uuid(),
  modelId: z.string().max(100).optional(),
  trigger: z.enum(["submit-message", "regenerate-message"]),
  message: z
    .object({
      id: z.string().max(200),
      role: z.literal("user"),
      parts: z.array(z.record(z.unknown())).max(12),
    })
    .optional(),
});

const MAX_BODY_BYTES = 12 * 1024 * 1024;

function jsonError(status: number, error: string) {
  return new Response(JSON.stringify({ error }), { status, headers: { "content-type": "application/json" } });
}

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const chat = await import("@/server/chat.server");
        const caller = await chat.userFromRequest(request);
        if (!caller) return jsonError(401, "Please sign in again.");

        const raw = await request.text();
        if (raw.length > MAX_BODY_BYTES) return jsonError(413, "Attachments are too large. Keep files under 4 MB.");
        const parsed = bodySchema.safeParse(JSON.parse(raw || "{}"));
        if (!parsed.success) return jsonError(400, "Invalid chat request.");
        const body = parsed.data;

        const acc = await import("@/server/account.server");
        let acct: Awaited<ReturnType<typeof acc.loadAccount>>;
        try {
          acct = await acc.loadAccount(caller.supabase, caller.userId);
          acc.toolEnabled(acct, "chat");
          await acc.assertUsageAllowed(acct, "chat");
        } catch (e) {
          return jsonError(403, (e as Error).message);
        }
        const admin = await acc.getAdmin();

        // Thread must belong to the caller (RLS client).
        const { data: thread } = await caller.supabase
          .from("conversations")
          .select("*")
          .eq("id", body.threadId)
          .eq("user_id", caller.userId)
          .maybeSingle();
        if (!thread) return jsonError(404, "Conversation not found.");

        // Model access: enabled, plan tier, connected to the gateway.
        const { data: models } = await admin.from("ai_models").select("*").eq("kind", "chat").eq("is_enabled", true).order("sort_order");
        const list = models ?? [];
        const model = (body.modelId && list.find((m) => m.id === body.modelId)) || list.find((m) => m.is_default) || list[0];
        if (!model) return jsonError(503, "No chat model is available right now.");
        if (!acct.isOwner && acct.plan.tier < model.min_plan_tier) return jsonError(403, `${model.display_name} requires a higher plan.`);
        if (!chat.isConnectedChatModel(model.id)) return jsonError(503, `${model.display_name} isn't connected to an AI provider yet.`);
        const modelId = model.id;

        // Daily chat quota for ordinary users.
        if (!acct.isOwner && body.trigger === "submit-message") {
          const dayStart = new Date();
          dayStart.setUTCHours(0, 0, 0, 0);
          const { count } = await admin
            .from("chat_messages")
            .select("id", { count: "exact", head: true })
            .eq("user_id", caller.userId)
            .eq("role", "user")
            .gte("created_at", dayStart.toISOString());
          if ((count ?? 0) >= acct.plan.daily_chat_limit) {
            return jsonError(429, `Daily chat limit reached for the ${acct.plan.name} plan (${acct.plan.daily_chat_limit}/day).`);
          }
        }

        // Save the user's message unless it is already stored (regenerate after a failed send).
        let alreadySaved = false;
        if (body.message && body.trigger === "regenerate-message") {
          const { data: existing } = await caller.supabase
            .from("chat_messages")
            .select("id")
            .eq("conversation_id", thread.id)
            .eq("client_id", body.message.id)
            .maybeSingle();
          alreadySaved = !!existing;
        }
        if (body.trigger === "submit-message" && !body.message) return jsonError(400, "Message missing.");
        if (body.message && !alreadySaved) {
          const { error } = await caller.supabase.from("chat_messages").insert({
            conversation_id: thread.id,
            user_id: caller.userId,
            role: "user",
            client_id: body.message.id,
            parts: body.message.parts as never,
            model_id: modelId,
          });
          if (error) return jsonError(500, "Could not save your message.");
        } else if (body.trigger === "regenerate-message") {
          // Regenerate: drop assistant replies after the latest user message.
          const { data: lastUser } = await caller.supabase
            .from("chat_messages")
            .select("created_at")
            .eq("conversation_id", thread.id)
            .eq("role", "user")
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          if (!lastUser) return jsonError(400, "Nothing to regenerate.");
          await caller.supabase.from("chat_messages").delete().eq("conversation_id", thread.id).eq("role", "assistant").gte("created_at", lastUser.created_at);
        }

        const { data: history } = await caller.supabase
          .from("chat_messages")
          .select("role, parts, created_at")
          .eq("conversation_id", thread.id)
          .order("created_at", { ascending: false })
          .limit(40);
        const rows = (history ?? []).reverse();
        const messages = chat.toGatewayMessages(rows, model.supports_images);

        const costs = await acc.getCosts();
        const ref = crypto.randomUUID();
        let charged = 0;
        try {
          charged = await acc.charge(acct, model.credit_cost ?? costs["chat"] ?? 1, `Chat: ${model.display_name}`, ref);
        } catch (e) {
          return jsonError(402, (e as Error).message);
        }

        // Title new conversations from the first message.
        if (thread.title === "New chat" && body.message) {
          const first = body.message.parts.find((p) => p["type"] === "text");
          const text = typeof first?.["text"] === "string" ? first["text"] : "";
          if (text.trim()) {
            await caller.supabase.from("conversations").update({ title: text.trim().replace(/\s+/g, " ").slice(0, 60) }).eq("id", thread.id);
          }
        }
        await caller.supabase.from("conversations").update({ updated_at: new Date().toISOString(), model_id: modelId }).eq("id", thread.id);

        const { createUIMessageStream, createUIMessageStreamResponse } = await import("ai");
        const textId = crypto.randomUUID();
        const assistantId = crypto.randomUUID();
        let text = "";
        let failed: string | null = null;

        const stream = createUIMessageStream({
          execute: async ({ writer }) => {
            writer.write({ type: "start", messageId: assistantId });
            writer.write({ type: "text-start", id: textId });
            try {
              for await (const delta of chat.streamModelText(modelId, messages, request.signal)) {
                text += delta;
                writer.write({ type: "text-delta", id: textId, delta });
              }
            } catch (e) {
              if (!request.signal.aborted) {
                failed = acc.friendlyAiError(e);
                throw new Error(failed);
              }
            } finally {
              writer.write({ type: "text-end", id: textId });
              if (text.trim()) {
                await admin.from("chat_messages").insert({
                  conversation_id: thread.id,
                  user_id: caller.userId,
                  role: "assistant",
                  client_id: assistantId,
                  parts: [{ type: "text", text }],
                  model_id: modelId,
                });
              } else if (charged > 0) {
                await acc.refund(caller.userId, charged, "Refund: chat reply failed", ref);
              }
              await acc.logActivity(caller.userId, "chat.message", { model: modelId, ok: !failed });
            }
          },
          onError: (e) => failed ?? (e instanceof Error ? e.message : "The AI reply failed."),
        });
        return createUIMessageStreamResponse({ stream });
      },
    },
  },
});
