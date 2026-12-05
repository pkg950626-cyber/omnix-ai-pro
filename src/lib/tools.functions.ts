import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { VOICES } from "@/lib/tools-config";

const SYSTEM: Record<string, (o: Record<string, string>) => string> = {
  writer: (o) => `You are OMNIX Writer. Write a polished ${o["format"] ?? "piece"} in a ${o["tone"] ?? "professional"} tone. Use Markdown headings and formatting where helpful.`,
  story: (o) => `You are OMNIX Storyteller. Write an original ${o["length"] ?? "medium"}-length ${o["genre"] ?? "fantasy"} story with a title, vivid scenes and a satisfying ending. Use Markdown.`,
  code: (o) => `You are OMNIX Code, an expert software engineer. Task: ${o["task"] ?? "Write code"}. Answer with clear explanations and fenced code blocks with language tags.`,
  translate: (o) => `Translate the user's text into ${o["language"] ?? "English"}. Preserve meaning, tone and formatting. Return only the translation.`,
  summarize: (o) => `Summarize the user's text as ${o["style"] ?? "bullet points"}. Be accurate and concise. Use Markdown.`,
  prompt: (o) => `You are a prompt engineer. Create 3 excellent, detailed prompts for a ${o["target"] ?? "image generator"} based on the user's idea. Number them and keep each under 120 words.`,
};

export const runTextTool = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      tool: z.enum(["writer", "story", "code", "translate", "summarize", "prompt"]),
      input: z.string().trim().min(1).max(20000),
      options: z.record(z.string().max(60)).default({}),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const acc = await import("@/server/account.server");
    const acct = await acc.loadAccount(context.supabase, context.userId);
    acc.toolEnabled(acct, data.tool);
    await acc.assertUsageAllowed(acct, "chat");
    const costs = await acc.getCosts();
    const ref = crypto.randomUUID();
    const charged = await acc.charge(acct, costs["tool"] ?? 1, `AI tool: ${data.tool}`, ref);
    const { generateChatCompletion } = await import("@lovable.dev/ai-gateway");
    try {
      const res = await generateChatCompletion({
        model: "openai/gpt-6-astra",
        messages: [
          { role: "system", content: SYSTEM[data.tool]!(data.options) },
          { role: "user", content: data.input },
        ],
      });
      const text = res.choices?.[0]?.message?.content;
      await acc.logActivity(acct.userId, "tool.run", { tool: data.tool });
      return { text: typeof text === "string" ? text : "", charged };
    } catch (e) {
      await acc.refund(acct.userId, charged, `Refund: ${data.tool}`, ref);
      throw new Error(acc.friendlyAiError(e));
    }
  });

export const generateVoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ text: z.string().trim().min(1).max(3000), voice: z.enum(VOICES as [string, ...string[]]), style: z.string().max(80).optional() }).parse)
  .handler(async ({ data, context }) => {
    const acc = await import("@/server/account.server");
    const acct = await acc.loadAccount(context.supabase, context.userId);
    acc.toolEnabled(acct, "voice");
    await acc.assertUsageAllowed(acct, "voice");
    const admin = await acc.getAdmin();
    const { data: gen, error } = await admin
      .from("generations")
      .insert({ user_id: acct.userId, kind: "voice", status: "processing", prompt: data.text, model_id: "google/gemini-3.1-flash-tts-preview", params: { voice: data.voice, style: data.style ?? null } as never })
      .select("*")
      .single();
    if (error || !gen) throw new Error(error?.message ?? "Could not create job");
    const costs = await acc.getCosts();
    let charged = 0;
    try {
      charged = await acc.charge(acct, costs["voice"] ?? 5, "Voice generation", gen.id);
    } catch (e) {
      await admin.from("generations").update({ status: "failed", error: (e as Error).message }).eq("id", gen.id);
      throw e;
    }
    await admin.from("generations").update({ credits_charged: charged }).eq("id", gen.id);
    const { generateSpeech } = await import("@lovable.dev/ai-gateway");
    try {
      const bin = await generateSpeech({
        model: "google/gemini-3.1-flash-tts-preview",
        contents: [{ role: "user", parts: [{ text: data.style ? `Say ${data.style}: ${data.text}` : data.text }] }],
        generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: data.voice } } } },
      });
      const blob = await bin.blob();
      const path = `${acct.userId}/generations/${gen.id}/voice.wav`;
      const { error: upErr } = await admin.storage.from("media").upload(path, blob, { contentType: bin.contentType || "audio/wav", upsert: true });
      if (upErr) throw new Error(upErr.message);
      const { data: done } = await admin.from("generations").update({ status: "completed", progress: 100, output_paths: [path], completed_at: new Date().toISOString() }).eq("id", gen.id).select("*").single();
      return done!;
    } catch (e) {
      const msg = acc.friendlyAiError(e);
      await admin.from("generations").update({ status: "failed", error: msg }).eq("id", gen.id);
      await acc.refund(acct.userId, charged, "Refund: failed voice", gen.id);
      throw new Error(msg);
    }
  });

export const enhanceImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ sourcePath: z.string().max(400), mode: z.enum(["enhance", "upscale", "relight", "restore"]) }).parse)
  .handler(async ({ data, context }) => {
    if (!data.sourcePath.startsWith(`${context.userId}/`)) throw new Error("Invalid image");
    const acc = await import("@/server/account.server");
    const acct = await acc.loadAccount(context.supabase, context.userId);
    acc.toolEnabled(acct, "enhance");
    await acc.assertUsageAllowed(acct, "image");
    const admin = await acc.getAdmin();
    const { data: file, error: dlErr } = await admin.storage.from("media").download(data.sourcePath);
    if (dlErr || !file) throw new Error("Could not read the image");
    const { data: gen, error } = await admin
      .from("generations")
      .insert({ user_id: acct.userId, kind: "image", status: "processing", prompt: `Image enhancer: ${data.mode}`, style: "enhance", model_id: "openai/gpt-image-2.5-sunburst", params: { mode: data.mode, sourcePath: data.sourcePath } as never })
      .select("*")
      .single();
    if (error || !gen) throw new Error(error?.message ?? "Could not create job");
    const costs = await acc.getCosts();
    let charged = 0;
    try {
      charged = await acc.charge(acct, costs["image"] ?? 10, "Image enhancer", gen.id);
    } catch (e) {
      await admin.from("generations").update({ status: "failed", error: (e as Error).message }).eq("id", gen.id);
      throw e;
    }
    await admin.from("generations").update({ credits_charged: charged }).eq("id", gen.id);
    const instructions: Record<string, string> = {
      enhance: "Enhance this photo: improve sharpness, clarity, color balance and detail while keeping the exact same content, composition and identity.",
      upscale: "Recreate this exact image at higher fidelity with crisp fine detail and no artifacts. Keep everything identical.",
      relight: "Improve the lighting of this photo with flattering, professional studio-quality light. Keep the same content and composition.",
      restore: "Restore this photo: remove noise, scratches and blur, recover detail and natural colors. Keep the same content.",
    };
    const { editImage } = await import("@lovable.dev/ai-gateway");
    try {
      const res = await editImage({ model: "openai/gpt-image-2.5-sunburst", image: file, prompt: instructions[data.mode]!, quality: "high" });
      const b64 = res.data?.[0]?.b64_json;
      if (!b64) throw new Error("The provider returned no image.");
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const path = `${acct.userId}/generations/${gen.id}/enhanced.png`;
      const { error: upErr } = await admin.storage.from("media").upload(path, bytes, { contentType: "image/png", upsert: true });
      if (upErr) throw new Error(upErr.message);
      const { data: done } = await admin.from("generations").update({ status: "completed", progress: 100, output_paths: [path], completed_at: new Date().toISOString() }).eq("id", gen.id).select("*").single();
      return done!;
    } catch (e) {
      const msg = acc.friendlyAiError(e);
      await admin.from("generations").update({ status: "failed", error: msg }).eq("id", gen.id);
      await acc.refund(acct.userId, charged, "Refund: failed enhancement", gen.id);
      throw new Error(msg);
    }
  });
