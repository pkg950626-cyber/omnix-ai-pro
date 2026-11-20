// Server-only video job engine. Import dynamically inside handlers.
import type { Tables, Json } from "@/integrations/supabase/types";
import { getAdmin, refund, friendlyAiError } from "./account.server";

export type VideoParams = {
  seconds: number;
  clips: number[];
  aspect: "16:9" | "9:16";
  resolution: "360p" | "720p" | "1080p";
  imagePath?: string | null;
  style?: string | null;
  currentClip: number;
  clipProgress?: number;
  gif?: { fps: number; width: number; speed: number } | null;
  videoReady?: boolean;
};

const VEO = new Set(["google/veo-3.1", "google/veo-3.1-fast", "google/veo-3.1-lite"]);

export function isVeo(modelId: string) {
  return VEO.has(modelId);
}

function veoSize(aspect: "16:9" | "9:16", resolution: string) {
  const hd = resolution === "1080p";
  if (aspect === "9:16") return hd ? "1080x1920" : "720x1280";
  return hd ? "1920x1080" : "1280x720";
}

async function loadImageBase64(path: string) {
  const admin = await getAdmin();
  const { data, error } = await admin.storage.from("media").download(path);
  if (error || !data) throw new Error("Could not read the source image.");
  const buf = new Uint8Array(await data.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { data: btoa(bin), mime: data.type || "image/png" };
}

/** Starts provider clip `index` for a generation. Returns the provider job id. */
export async function startClip(gen: Tables<"generations">, params: VideoParams, index: number): Promise<string> {
  const { generateVideo } = await import("@lovable.dev/ai-gateway");
  const seconds = params.clips[index] ?? 8;
  const base = gen.enhanced_prompt || gen.prompt;
  const stylePart = params.style ? ` Style: ${params.style}.` : "";
  const continuity = index > 0 ? ` This is part ${index + 1} of ${params.clips.length}; continue seamlessly from the previous shot with the same subject, setting and lighting.` : "";
  const prompt = `${base}${stylePart}${continuity}`;
  const modelId = gen.model_id ?? "google/gemini-omni-1.1-flash";

  if (isVeo(modelId)) {
    const veoSeconds = (seconds <= 4 ? 4 : seconds <= 6 ? 6 : 8) as 4 | 6 | 8;
    const job = await generateVideo({
      model: modelId as "google/veo-3.1",
      prompt,
      seconds: veoSeconds,
      size: veoSize(params.aspect, params.resolution),
    });
    return job.id;
  }

  const input =
    index === 0 && params.imagePath
      ? await (async () => {
          const img = await loadImageBase64(params.imagePath!);
          return [
            { type: "text" as const, text: prompt },
            { type: "image" as const, data: img.data, mime_type: img.mime },
          ];
        })()
      : prompt;
  const job = await generateVideo({
    model: "google/gemini-omni-1.1-flash",
    input,
    response_format: {
      type: "video",
      duration: `${Math.max(1, Math.min(8, seconds))}s`,
      resolution: params.resolution,
      aspect_ratio: params.aspect,
    },
  });
  return job.id;
}

async function failGeneration(gen: Tables<"generations">, message: string) {
  const admin = await getAdmin();
  const params = gen.params as unknown as VideoParams;
  const done = gen.output_paths.length;
  const total = params?.clips?.length || 1;
  const refundAmount = done === 0 ? gen.credits_charged : Math.floor((gen.credits_charged * (total - done)) / total);
  await admin
    .from("generations")
    .update({ status: "failed", error: message, completed_at: new Date().toISOString() })
    .eq("id", gen.id);
  if (refundAmount > 0) await refund(gen.user_id, refundAmount, `Refund: failed ${gen.kind}`, gen.id);
}

/**
 * Advances a video/GIF generation one step. Safe to call repeatedly (refresh-safe):
 * checks the current provider clip, stores finished clips, starts the next clip.
 */
export async function advanceGeneration(gen: Tables<"generations">): Promise<Tables<"generations">> {
  if (gen.status !== "processing" && gen.status !== "queued") return gen;
  const admin = await getAdmin();
  const { getVideo, downloadVideo } = await import("@lovable.dev/ai-gateway");
  const params = { ...(gen.params as unknown as VideoParams) };
  if (params.videoReady) return gen; // waiting for browser GIF conversion

  const idx = params.currentClip ?? 0;
  const jobId = gen.provider_job_ids[idx];

  // Clip not yet started (e.g. a previous start hit the provider rate limit)
  if (!jobId) {
    try {
      const newId = await startClip(gen, params, idx);
      const { data } = await admin
        .from("generations")
        .update({ provider_job_ids: [...gen.provider_job_ids, newId], status: "processing" })
        .eq("id", gen.id)
        .select("*")
        .single();
      return data ?? gen;
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === "rate_limited") return gen; // retry on next poll
      await failGeneration(gen, friendlyAiError(e));
      const { data } = await admin.from("generations").select("*").eq("id", gen.id).single();
      return data ?? gen;
    }
  }

  let job: { status?: string; progress?: number; error?: { message?: string } };
  try {
    job = (await getVideo(jobId)) as typeof job;
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "rate_limited" || code === "network_error" || code === "timeout") return gen;
    await failGeneration(gen, friendlyAiError(e));
    const { data } = await admin.from("generations").select("*").eq("id", gen.id).single();
    return data ?? gen;
  }

  const total = params.clips.length;
  if (job.status === "failed") {
    await failGeneration(gen, job.error?.message || "The video provider could not generate this clip.");
    const { data } = await admin.from("generations").select("*").eq("id", gen.id).single();
    return data ?? gen;
  }

  if (job.status !== "completed") {
    const clipProgress = Math.max(0, Math.min(100, job.progress ?? 0));
    const overall = Math.round(((idx + clipProgress / 100) / total) * (gen.kind === "gif" ? 90 : 100));
    const { data } = await admin
      .from("generations")
      .update({ progress: overall, params: { ...params, clipProgress } as unknown as Json })
      .eq("id", gen.id)
      .select("*")
      .single();
    return data ?? gen;
  }

  // Completed clip: store it once.
  const path = `${gen.user_id}/generations/${gen.id}/clip-${idx + 1}.mp4`;
  if (!gen.output_paths.includes(path)) {
    const bin = await downloadVideo(jobId);
    const blob = await bin.blob();
    const { error: upErr } = await admin.storage.from("media").upload(path, blob, { contentType: "video/mp4", upsert: true });
    if (upErr) throw new Error(upErr.message);
  }
  const outputs = gen.output_paths.includes(path) ? gen.output_paths : [...gen.output_paths, path];
  const nextIdx = idx + 1;

  if (nextIdx >= total) {
    const isGif = gen.kind === "gif";
    const { data } = await admin
      .from("generations")
      .update({
        output_paths: outputs,
        progress: isGif ? 90 : 100,
        status: isGif ? "processing" : "completed",
        completed_at: isGif ? null : new Date().toISOString(),
        params: { ...params, currentClip: nextIdx, clipProgress: 100, videoReady: isGif ? true : undefined } as unknown as Json,
      })
      .eq("id", gen.id)
      .select("*")
      .single();
    return data ?? gen;
  }

  // Start next clip
  const nextParams = { ...params, currentClip: nextIdx, clipProgress: 0 };
  let ids = gen.provider_job_ids;
  try {
    const nextId = await startClip({ ...gen, output_paths: outputs }, nextParams, nextIdx);
    ids = [...ids, nextId];
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code !== "rate_limited") {
      await admin.from("generations").update({ output_paths: outputs }).eq("id", gen.id);
      await failGeneration({ ...gen, output_paths: outputs }, friendlyAiError(e));
      const { data } = await admin.from("generations").select("*").eq("id", gen.id).single();
      return data ?? gen;
    }
  }
  const { data } = await admin
    .from("generations")
    .update({
      output_paths: outputs,
      provider_job_ids: ids,
      progress: Math.round((nextIdx / total) * (gen.kind === "gif" ? 90 : 100)),
      params: nextParams as unknown as Json,
    })
    .eq("id", gen.id)
    .select("*")
    .single();
  return data ?? gen;
}

export { failGeneration };
