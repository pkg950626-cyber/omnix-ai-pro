import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { pollGeneration } from "@/lib/studio.functions";
import { useAccount, signedMediaUrl } from "@/lib/auth";

export type Generation = Tables<"generations">;
export type AiModel = Tables<"ai_models">;

export function useModels(kind: "chat" | "image" | "video" | "voice") {
  const { data: account } = useAccount();
  const q = useQuery({
    queryKey: ["models", kind],
    queryFn: async () => {
      const { data, error } = await supabase.from("ai_models").select("*").eq("kind", kind).eq("is_enabled", true).order("sort_order");
      if (error) throw error;
      return data;
    },
  });
  const tier = account?.plan?.tier ?? 0;
  const models = (q.data ?? []).map((m) => ({ ...m, locked: !account?.isOwner && tier < m.min_plan_tier }));
  return { ...q, models, defaultModel: models.find((m) => m.is_default && !m.locked) ?? models.find((m) => !m.locked) };
}

export function useCosts() {
  return useQuery({
    queryKey: ["credit-costs"],
    queryFn: async () => {
      const { data, error } = await supabase.from("credit_costs").select("key, credits");
      if (error) throw error;
      return Object.fromEntries(data.map((r) => [r.key, r.credits])) as Record<string, number>;
    },
    staleTime: 60_000,
  });
}

export function useGenerations(kinds: Generation["kind"][], limit = 30) {
  return useQuery({
    queryKey: ["generations", kinds.join(","), limit],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const { data, error } = await supabase
        .from("generations")
        .select("*")
        .eq("user_id", u.user!.id)
        .in("kind", kinds)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return data;
    },
  });
}

/** Polls running video/GIF jobs on the server so they advance and survive page reloads. */
export function useJobPoller(gens: Generation[] | undefined) {
  const poll = useServerFn(pollGeneration);
  const qc = useQueryClient();
  const running = (gens ?? []).filter(
    (g) => (g.status === "processing" || g.status === "queued") && (g.kind === "video" || g.kind === "gif") && !(g.params as { videoReady?: boolean })?.videoReady,
  );
  const ids = running.map((g) => g.id).join(",");
  useEffect(() => {
    if (!ids) return;
    let stop = false;
    const tick = async () => {
      for (const id of ids.split(",")) {
        if (stop) return;
        try {
          await poll({ data: { id } });
        } catch {
          /* transient */
        }
      }
      if (!stop) {
        qc.invalidateQueries({ queryKey: ["generations"] });
        qc.invalidateQueries({ queryKey: ["account"] });
      }
    };
    tick();
    const t = setInterval(tick, 5000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [ids, poll, qc]);
}

export function useSignedUrls(paths: string[]) {
  return useQuery({
    queryKey: ["signed", paths.join("|")],
    enabled: paths.length > 0,
    staleTime: 50 * 60_000,
    queryFn: async () => Promise.all(paths.map((p) => signedMediaUrl(p, 60 * 60))),
  });
}

export async function downloadPath(path: string, filename?: string) {
  const url = await signedMediaUrl(path, 300);
  const res = await fetch(url);
  const blob = await res.blob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename ?? path.split("/").pop() ?? "omnix-file";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function mediaPaths(g: Generation) {
  if (g.kind === "gif") return g.output_paths.filter((p) => p.endsWith(".gif"));
  return g.output_paths;
}

export async function uploadToMedia(file: Blob, name: string) {
  const { data: u } = await supabase.auth.getUser();
  const path = `${u.user!.id}/uploads/${crypto.randomUUID()}-${name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const { error } = await supabase.storage.from("media").upload(path, file, { contentType: file.type || undefined });
  if (error) throw error;
  return path;
}
