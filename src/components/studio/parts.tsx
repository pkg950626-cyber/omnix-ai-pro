import { useEffect, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Trash2, Bookmark, BookmarkCheck, RotateCcw, XCircle, Loader2, Coins, Play } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { relativeTime } from "@/lib/format";
import { cancelGeneration, completeGif } from "@/lib/studio.functions";
import { videoToGif } from "@/lib/gif";
import { signedMediaUrl } from "@/lib/auth";
import { downloadPath, mediaPaths, useSignedUrls, type Generation } from "./use-studio";

export function StatusBadge({ status }: { status: Generation["status"] }) {
  const map: Record<string, string> = {
    queued: "bg-muted text-muted-foreground",
    processing: "bg-primary/15 text-cyan",
    completed: "bg-success/15 text-success",
    failed: "bg-destructive/15 text-destructive",
    cancelled: "bg-muted text-muted-foreground",
  };
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium capitalize", map[status])}>
      {status === "processing" && <span className="size-1.5 animate-pulse rounded-full bg-cyan" />}
      {status}
    </span>
  );
}

export function Chips<T extends string>({ value, onChange, options, disabled }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; disabled?: boolean; hint?: string }[]; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          disabled={disabled || o.disabled}
          title={o.hint}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-full border px-3 py-1.5 text-xs transition disabled:cursor-not-allowed disabled:opacity-40",
            value === o.value ? "border-primary bg-primary/15 text-foreground shadow-glow" : "border-border text-muted-foreground hover:border-primary/50 hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-muted-foreground">
        <span>{label}</span>
        {hint && <span className="normal-case tracking-normal">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

export function CostPill({ cost, isOwner }: { cost: number; isOwner: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
      <Coins className="size-3.5 text-cyan" />
      {isOwner ? "Free for owners" : `${cost} credits`}
    </span>
  );
}

export function GeneratingState({ label, progress }: { label: string; progress?: number | null }) {
  return (
    <div className="relative flex aspect-video w-full flex-col items-center justify-center gap-4 overflow-hidden rounded-2xl border border-glass-border bg-card/60">
      <div className="absolute inset-0 animate-shimmer" />
      <div className="relative grid size-16 place-items-center">
        <span className="absolute inset-0 rounded-full border border-primary/60 animate-pulse-ring" />
        <span className="absolute inset-2 rounded-full bg-primary-gradient opacity-80 blur-md" />
        <Loader2 className="relative size-6 animate-spin text-primary-foreground" />
      </div>
      <div className="relative text-sm text-muted-foreground">{label}</div>
      {typeof progress === "number" && (
        <div className="relative w-1/2"><Progress value={progress} className="h-1.5" /></div>
      )}
    </div>
  );
}

/** Plays ordered clips back-to-back as one continuous video. */
export function ClipPlayer({ urls, className }: { urls: string[]; className?: string | undefined }) {
  const [i, setI] = useState(0);
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => setI(0), [urls.join("|")]);
  useEffect(() => {
    if (i > 0) ref.current?.play().catch(() => {});
  }, [i]);
  if (!urls.length) return null;
  return (
    <div className={cn("relative", className)}>
      <video
        ref={ref}
        key={urls[i]}
        src={urls[i]}
        controls
        playsInline
        className="w-full rounded-xl bg-background"
        onEnded={() => setI((x) => (x + 1 < urls.length ? x + 1 : x))}
      />
      {urls.length > 1 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <Play className="size-3" /> Clip {i + 1} of {urls.length}
          {urls.map((_, n) => (
            <button key={n} onClick={() => setI(n)} className={cn("h-1.5 w-6 rounded-full", n === i ? "bg-primary" : "bg-muted")} aria-label={`Play clip ${n + 1}`} />
          ))}
        </div>
      )}
    </div>
  );
}

export function MediaView({ gen, className }: { gen: Generation; className?: string }) {
  const paths = mediaPaths(gen);
  const { data: urls } = useSignedUrls(paths);
  if (!paths.length) return null;
  if (!urls) return <div className={cn("aspect-square w-full animate-shimmer rounded-xl bg-muted", className)} />;
  if (gen.kind === "video") return <ClipPlayer urls={urls} className={className} />;
  if (gen.kind === "voice") return <audio src={urls[0]} controls className="w-full" />;
  return (
    <div className={cn("grid gap-2", urls.length > 1 && "grid-cols-2", className)}>
      {urls.map((u) => (
        <img key={u} src={u} alt={gen.prompt} className="w-full rounded-xl object-cover" loading="lazy" />
      ))}
    </div>
  );
}

/** Finishes GIF jobs whose source video is ready by encoding the GIF in the browser. */
export function useGifFinisher(gens: Generation[] | undefined) {
  const finish = useServerFn(completeGif);
  const qc = useQueryClient();
  const busy = useRef(new Set<string>());
  const [progress, setProgress] = useState<Record<string, number>>({});
  useEffect(() => {
    for (const g of gens ?? []) {
      const p = g.params as { videoReady?: boolean; gif?: { fps: number; width: number; speed: number } };
      if (g.kind !== "gif" || g.status !== "processing" || !p?.videoReady || busy.current.has(g.id)) continue;
      busy.current.add(g.id);
      (async () => {
        try {
          const src = g.output_paths.find((x) => !x.endsWith(".gif"));
          if (!src) throw new Error("Source video missing");
          const url = await signedMediaUrl(src, 600);
          const local = URL.createObjectURL(await (await fetch(url)).blob());
          const blob = await videoToGif(local, { ...(p.gif ?? { fps: 12, width: 480, speed: 1 }), maxSeconds: 8, onProgress: (x) => setProgress((s) => ({ ...s, [g.id]: x })) });
          URL.revokeObjectURL(local);
          const path = `${g.user_id}/generations/${g.id}/animation.gif`;
          const { error } = await supabase.storage.from("media").upload(path, blob, { contentType: "image/gif", upsert: true });
          if (error) throw error;
          await finish({ data: { id: g.id, path } });
          toast.success("GIF ready");
        } catch (e) {
          await finish({ data: { id: g.id, path: null, error: (e as Error).message } });
          toast.error((e as Error).message);
        } finally {
          qc.invalidateQueries({ queryKey: ["generations"] });
          qc.invalidateQueries({ queryKey: ["account"] });
        }
      })();
    }
  }, [gens, finish, qc]);
  return progress;
}

export function GenerationCard({ gen, onRetry, compact, gifProgress }: { gen: Generation; onRetry?: (g: Generation) => void; compact?: boolean; gifProgress?: number | undefined }) {
  const qc = useQueryClient();
  const cancel = useServerFn(cancelGeneration);
  const [busy, setBusy] = useState(false);
  const paths = mediaPaths(gen);
  const params = gen.params as { clips?: number[]; currentClip?: number; videoReady?: boolean; seconds?: number };
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["generations"] });
    qc.invalidateQueries({ queryKey: ["account"] });
  };
  const running = gen.status === "processing" || gen.status === "queued";
  const clipInfo = params?.clips && params.clips.length > 1 ? ` · clip ${Math.min((params.currentClip ?? 0) + 1, params.clips.length)} of ${params.clips.length}` : "";
  const label =
    gen.kind === "gif" && params?.videoReady
      ? `Encoding GIF in your browser${gifProgress ? ` · ${Math.round(gifProgress * 100)}%` : ""}`
      : `Generating ${gen.kind}${clipInfo} · ${gen.progress}%`;

  return (
    <div className="glass group overflow-hidden rounded-2xl p-3">
      {running ? (
        <GeneratingState label={label} progress={gen.kind === "gif" && params?.videoReady ? (gifProgress ?? 0) * 100 : gen.progress} />
      ) : gen.status === "completed" ? (
        <MediaView gen={gen} />
      ) : (
        <div className="flex aspect-video items-center justify-center rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
          {gen.error ?? (gen.status === "cancelled" ? "Cancelled" : "Failed")}
        </div>
      )}
      <div className="mt-3 space-y-2 px-1">
        {!compact && <p className="line-clamp-2 text-sm">{gen.prompt}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <StatusBadge status={gen.status} />
            <span>{relativeTime(gen.created_at)}</span>
            {gen.credits_charged > 0 && <span>· {gen.credits_charged} cr</span>}
          </div>
          <div className="flex items-center gap-0.5">
            {gen.status === "completed" &&
              paths.map((p, n) => (
                <Button key={p} size="icon" variant="ghost" className="size-8" title={paths.length > 1 ? `Download ${n + 1}` : "Download"} onClick={() => downloadPath(p, `omnix-${gen.kind}-${gen.id.slice(0, 6)}-${n + 1}.${p.split(".").pop()}`)}>
                  <Download />
                </Button>
              ))}
            {gen.status === "completed" && (
              <Button
                size="icon"
                variant="ghost"
                className="size-8"
                title={gen.is_saved ? "Remove from library" : "Save to library"}
                onClick={async () => {
                  const { error } = await supabase.from("generations").update({ is_saved: !gen.is_saved }).eq("id", gen.id);
                  if (error) { toast.error(error.message); return; }
                  refresh();
                }}
              >
                {gen.is_saved ? <BookmarkCheck className="text-cyan" /> : <Bookmark />}
              </Button>
            )}
            {(gen.status === "failed" || gen.status === "cancelled" || gen.status === "completed") && onRetry && (
              <Button size="icon" variant="ghost" className="size-8" title={gen.status === "completed" ? "Regenerate" : "Retry"} onClick={() => onRetry(gen)}>
                <RotateCcw />
              </Button>
            )}
            {running && !params?.videoReady && (
              <Button
                size="icon"
                variant="ghost"
                className="size-8"
                title="Cancel (clips already rendering at the provider will finish but won't be saved)"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const r = await cancel({ data: { id: gen.id } });
                    toast.success(r.refunded ? `Cancelled · ${r.refunded} credits refunded` : "Cancelled");
                    refresh();
                  } catch (e) {
                    toast.error((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <XCircle />
              </Button>
            )}
            {!running && (
              <Button
                size="icon"
                variant="ghost"
                className="size-8 text-muted-foreground hover:text-destructive"
                title="Delete"
                onClick={async () => {
                  if (!confirm("Delete this generation permanently?")) return;
                  if (gen.output_paths.length) await supabase.storage.from("media").remove(gen.output_paths);
                  const { error } = await supabase.from("generations").delete().eq("id", gen.id);
                  if (error) { toast.error(error.message); return; }
                  refresh();
                }}
              >
                <Trash2 />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
