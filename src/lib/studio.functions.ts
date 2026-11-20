import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { assertDurationAllowed, planClips, videoCost } from "@/lib/billing";

const STYLE_HINTS: Record<string, string> = {
  realistic: "ultra-realistic photography, natural lighting, sharp detail, 85mm lens",
  anime: "anime illustration, clean line art, vibrant cel shading",
  cartoon: "playful cartoon style, bold outlines, flat colors",
  cinematic: "cinematic film still, dramatic lighting, anamorphic, color graded",
  fantasy: "epic fantasy art, magical atmosphere, rich detail",
  "3d": "high-end 3D render, global illumination, physically based materials",
  digital: "digital painting, concept art, painterly detail",
  cyberpunk: "cyberpunk aesthetic, neon lights, rain-soaked city, high contrast",
  animation: "smooth stylized animation, expressive motion",
};

async function accessibleModel(
  supabase: Parameters<typeof import("@/server/account.server").loadAccount>[0],
  acct: Awaited<ReturnType<typeof import("@/server/account.server").loadAccount>>,
  kind: "image" | "video",
  modelId?: string,
) {
  const { getAdmin } = await import("@/server/account.server");
  const admin = await getAdmin();
  const q = admin.from("ai_models").select("*").eq("kind", kind).eq("is_enabled", true);
  const { data: models } = await q.order("sort_order");
  const list = models ?? [];
  const model = modelId ? list.find((m) => m.id === modelId) : list.find((m) => m.is_default) ?? list[0];
  if (!model) throw new Error(`No ${kind} model is currently available.`);
  if (!acct.isOwner && acct.plan.tier < model.min_plan_tier) {
    throw new Error(`${model.display_name} requires a higher plan.`);
  }
  void supabase;
  return model;
}

export const enhancePrompt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ prompt: z.string().trim().min(1).max(4000), kind: z.enum(["image", "video", "gif"]), style: z.string().max(40).optional() }).parse)
  .handler(async ({ data, context }) => {
    const { loadAccount, friendlyAiError } = await import("@/server/account.server");
    await loadAccount(context.supabase, context.userId);
    const { generateChatCompletion } = await import("@lovable.dev/ai-gateway");
    try {
      const res = await generateChatCompletion({
        model: "openai/gpt-6-astra",
        messages: [
          {
            role: "system",
            content: `You rewrite prompts for an AI ${data.kind === "image" ? "image" : "video"} generator. Return ONLY the improved prompt, one paragraph, under 90 words, vivid and specific about subject, composition, lighting${data.kind !== "image" ? ", camera motion and action" : ""}. Never add text overlays.`,
          },
          { role: "user", content: `${data.style ? `Style: ${data.style}. ` : ""}${data.prompt}` },
        ],
      });
      const text = res.choices?.[0]?.message?.content;
      return { prompt: (typeof text === "string" ? text : data.prompt).trim() };
    } catch (e) {
      throw new Error(friendlyAiError(e));
    }
  });

const imageInput = z.object({
  prompt: z.string().trim().min(1).max(4000),
  style: z.string().max(40).nullable().optional(),
  aspect: z.enum(["square", "portrait", "landscape"]),
  quality: z.enum(["low", "medium", "high"]),
  count: z.number().int().min(1).max(4),
  modelId: z.string().max(100).optional(),
});

export const generateImages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(imageInput.parse)
  .handler(async ({ data, context }) => {
    const acc = await import("@/server/account.server");
    const acct = await acc.loadAccount(context.supabase, context.userId);
    acc.toolEnabled(acct, "image");
    await acc.assertUsageAllowed(acct, "image");
    const model = await accessibleModel(context.supabase, acct, "image", data.modelId);
    const costs = await acc.getCosts();
    const unit = model.credit_cost ?? costs["image"] ?? 10;
    const admin = await acc.getAdmin();

    const { data: gen, error } = await admin
      .from("generations")
      .insert({
        user_id: acct.userId,
        kind: "image",
        status: "processing",
        prompt: data.prompt,
        style: data.style ?? null,
        model_id: model.id,
        params: { aspect: data.aspect, quality: data.quality, count: data.count } as Json,
      })
      .select("*")
      .single();
    if (error || !gen) throw new Error(error?.message ?? "Could not create job");

    let charged = 0;
    try {
      charged = await acc.charge(acct, unit * data.count, `Image × ${data.count}`, gen.id);
    } catch (e) {
      await admin.from("generations").update({ status: "failed", error: (e as Error).message }).eq("id", gen.id);
      throw e;
    }
    await admin.from("generations").update({ credits_charged: charged }).eq("id", gen.id);

    const fullPrompt = `${data.prompt}${data.style && STYLE_HINTS[data.style] ? `. ${STYLE_HINTS[data.style]}` : ""}`;
    const { generateImage } = await import("@lovable.dev/ai-gateway");
    try {
      const b64s: string[] = [];
      if (model.id === "openai/gpt-image-2.5-sunburst") {
        const size = data.aspect === "square" ? "1024x1024" : data.aspect === "portrait" ? "1024x1536" : "1536x1024";
        const res = await generateImage({ model: "openai/gpt-image-2.5-sunburst", prompt: fullPrompt, size, quality: data.quality, n: data.count });
        for (const d of res.data ?? []) if (d.b64_json) b64s.push(d.b64_json);
      } else {
        const aspect_ratio = data.aspect === "square" ? "1:1" : data.aspect === "portrait" ? "2:3" : "3:2";
        const results = await Promise.all(
          Array.from({ length: data.count }, () =>
            generateImage({ model: "google/gemini-3-pro-image", prompt: fullPrompt, image_config: { aspect_ratio } }),
          ),
        );
        for (const r of results) for (const d of (r as { data?: { b64_json?: string }[] }).data ?? []) if (d.b64_json) b64s.push(d.b64_json);
      }
      if (!b64s.length) throw new Error("The provider returned no images.");
      const paths: string[] = [];
      for (let i = 0; i < b64s.length; i++) {
        const bytes = Uint8Array.from(atob(b64s[i]!), (c) => c.charCodeAt(0));
        const path = `${acct.userId}/generations/${gen.id}/image-${i + 1}.png`;
        const { error: upErr } = await admin.storage.from("media").upload(path, bytes, { contentType: "image/png", upsert: true });
        if (upErr) throw new Error(upErr.message);
        paths.push(path);
      }
      const { data: done } = await admin
        .from("generations")
        .update({ status: "completed", progress: 100, output_paths: paths, completed_at: new Date().toISOString() })
        .eq("id", gen.id)
        .select("*")
        .single();
      await acc.logActivity(acct.userId, "image.generated", { count: paths.length });
      return done!;
    } catch (e) {
      const msg = acc.friendlyAiError(e);
      await admin.from("generations").update({ status: "failed", error: msg, completed_at: new Date().toISOString() }).eq("id", gen.id);
      await acc.refund(acct.userId, charged, "Refund: failed image generation", gen.id);
      throw new Error(msg);
    }
  });

const videoInput = z.object({
  prompt: z.string().trim().min(1).max(4000),
  style: z.string().max(40).nullable().optional(),
  aspect: z.enum(["16:9", "9:16"]),
  seconds: z.number().int().min(1).max(600),
  resolution: z.enum(["360p", "720p", "1080p"]),
  modelId: z.string().max(100).optional(),
  imagePath: z.string().max(400).nullable().optional(),
  kind: z.enum(["video", "gif"]).default("video"),
  gif: z.object({ fps: z.number().int().min(4).max(30), width: z.number().int().min(160).max(720), speed: z.number().min(0.25).max(4) }).nullable().optional(),
});

async function createVideoJob(
  context: { supabase: Parameters<typeof import("@/server/account.server").loadAccount>[0]; userId: string },
  data: z.infer<typeof videoInput>,
) {
  const acc = await import("@/server/account.server");
  const eng = await import("@/server/video.server");
  const acct = await acc.loadAccount(context.supabase, context.userId);
  acc.toolEnabled(acct, data.kind);
  await acc.assertUsageAllowed(acct, data.kind);
  if (data.kind === "video") assertDurationAllowed(data.seconds, acct.isOwner, acct.plan.max_video_seconds);
  else if (data.seconds > 8) throw new Error("GIF animations can be up to 8 seconds.");
  if (data.imagePath && !data.imagePath.startsWith(`${acct.userId}/`)) throw new Error("Invalid source image.");

  let model = await accessibleModel(context.supabase, acct, "video", data.kind === "gif" ? undefined : data.modelId);
  if (data.imagePath && eng.isVeo(model.id)) {
    model = await accessibleModel(context.supabase, acct, "video", "google/gemini-omni-1.1-flash");
  }
  const costs = await acc.getCosts();
  const cost = data.kind === "gif" ? (costs["gif"] ?? 20) : (model.credit_cost ?? videoCost(data.seconds, costs));
  const maxClip = model.max_clip_seconds ?? 8;
  const clips = planClips(data.seconds, maxClip, eng.isVeo(model.id) ? [4, 6, 8] : undefined);
  const params: import("@/server/video.server").VideoParams = {
    seconds: data.seconds,
    clips,
    aspect: data.aspect,
    resolution: data.kind === "gif" ? "360p" : data.resolution,
    imagePath: data.imagePath ?? null,
    style: data.style ? (STYLE_HINTS[data.style] ?? data.style) : null,
    currentClip: 0,
    gif: data.gif ?? null,
  };
  const admin = await acc.getAdmin();
  const { data: gen, error } = await admin
    .from("generations")
    .insert({
      user_id: acct.userId,
      kind: data.kind,
      status: "queued",
      prompt: data.prompt,
      style: data.style ?? null,
      model_id: model.id,
      params: params as unknown as Json,
    })
    .select("*")
    .single();
  if (error || !gen) throw new Error(error?.message ?? "Could not create job");

  let charged = 0;
  try {
    charged = await acc.charge(acct, cost, data.kind === "gif" ? "GIF animation" : `Video ${data.seconds}s`, gen.id);
  } catch (e) {
    await admin.from("generations").update({ status: "failed", error: (e as Error).message }).eq("id", gen.id);
    throw e;
  }
  const { data: started } = await admin
    .from("generations")
    .update({ credits_charged: charged, status: "processing" })
    .eq("id", gen.id)
    .select("*")
    .single();
  await acc.logActivity(acct.userId, `${data.kind}.started`, { seconds: data.seconds, clips: clips.length });
  // Kick off the first clip now; later clips advance via pollGeneration.
  return await eng.advanceGeneration(started!);
}

export const startVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(videoInput.parse)
  .handler(async ({ data, context }) => createVideoJob(context, data));

export const pollGeneration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { data: gen, error } = await context.supabase.from("generations").select("*").eq("id", data.id).single();
    if (error || !gen) throw new Error("Generation not found");
    if (gen.user_id !== context.userId) return gen;
    const eng = await import("@/server/video.server");
    return await eng.advanceGeneration(gen);
  });

export const cancelGeneration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const acc = await import("@/server/account.server");
    const admin = await acc.getAdmin();
    const { data: gen } = await context.supabase.from("generations").select("*").eq("id", data.id).eq("user_id", context.userId).single();
    if (!gen) throw new Error("Generation not found");
    if (gen.status !== "processing" && gen.status !== "queued") throw new Error("Only running jobs can be cancelled.");
    const total = ((gen.params as { clips?: number[] })?.clips?.length ?? 1) || 1;
    const done = gen.output_paths.length;
    const amount = Math.floor((gen.credits_charged * (total - done)) / total);
    await admin.from("generations").update({ status: "cancelled", completed_at: new Date().toISOString(), error: "Cancelled by user" }).eq("id", gen.id);
    await acc.refund(gen.user_id, amount, `Refund: cancelled ${gen.kind}`, gen.id);
    return { refunded: amount };
  });

const gifInput = z.object({
  mode: z.enum(["text", "image", "video"]),
  prompt: z.string().trim().max(4000).default(""),
  style: z.string().max(40).nullable().optional(),
  seconds: z.number().int().min(1).max(8),
  aspect: z.enum(["16:9", "9:16"]).default("16:9"),
  sourcePath: z.string().max(400).nullable().optional(),
  gif: z.object({ fps: z.number().int().min(4).max(30), width: z.number().int().min(160).max(720), speed: z.number().min(0.25).max(4) }),
});

/** GIF job. Text/image modes animate via the video model; video mode converts the user's own upload (no AI, no credits). */
export const createGifJob = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(gifInput.parse)
  .handler(async ({ data, context }) => {
    if (data.mode === "video") {
      if (!data.sourcePath?.startsWith(`${context.userId}/`)) throw new Error("Upload a video first.");
      const acc = await import("@/server/account.server");
      const acct = await acc.loadAccount(context.supabase, context.userId);
      acc.toolEnabled(acct, "gif");
      const admin = await acc.getAdmin();
      const { data: gen, error } = await admin
        .from("generations")
        .insert({
          user_id: context.userId,
          kind: "gif",
          status: "processing",
          prompt: data.prompt || "Video to GIF",
          style: data.style ?? null,
          progress: 90,
          output_paths: [data.sourcePath],
          params: { mode: "video", seconds: data.seconds, clips: [data.seconds], currentClip: 1, videoReady: true, gif: data.gif } as Json,
        })
        .select("*")
        .single();
      if (error || !gen) throw new Error(error?.message ?? "Could not create job");
      return gen;
    }
    if (!data.prompt) throw new Error("Describe the animation.");
    if (data.mode === "image" && !data.sourcePath) throw new Error("Upload an image first.");
    return createVideoJob(context, {
      prompt: data.prompt,
      style: data.style,
      aspect: data.aspect,
      seconds: Math.max(2, data.seconds),
      resolution: "360p",
      imagePath: data.mode === "image" ? data.sourcePath : null,
      kind: "gif",
      gif: data.gif,
    });
  });

export const completeGif = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), path: z.string().max(400).nullable(), error: z.string().max(500).optional() }).parse)
  .handler(async ({ data, context }) => {
    const acc = await import("@/server/account.server");
    const admin = await acc.getAdmin();
    const { data: gen } = await context.supabase.from("generations").select("*").eq("id", data.id).eq("user_id", context.userId).single();
    if (!gen || gen.kind !== "gif") throw new Error("GIF job not found");
    if (gen.status === "completed") return gen;
    if (!data.path) {
      await admin.from("generations").update({ status: "failed", error: data.error ?? "GIF conversion failed" }).eq("id", gen.id);
      await acc.refund(gen.user_id, gen.credits_charged, "Refund: failed GIF", gen.id);
      return gen;
    }
    if (!data.path.startsWith(`${context.userId}/generations/${gen.id}/`)) throw new Error("Invalid GIF path");
    const { data: done } = await admin
      .from("generations")
      .update({ status: "completed", progress: 100, output_paths: [data.path, ...gen.output_paths], completed_at: new Date().toISOString() })
      .eq("id", gen.id)
      .select("*")
      .single();
    await acc.logActivity(gen.user_id, "gif.generated", {});
    return done!;
  });
