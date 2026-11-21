import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Clapperboard, Info, Infinity as InfinityIcon } from "lucide-react";
import { Page, PageHeader } from "@/components/omnix/app-shell";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { useAccount } from "@/lib/auth";
import { startVideo } from "@/lib/studio.functions";
import { maxVideoSeconds, planClips, videoCost } from "@/lib/billing";
import { Chips, CostPill, Field, GenerationCard } from "@/components/studio/parts";
import { PromptBox } from "@/components/studio/prompt-box";
import { ModelSelect } from "@/components/studio/model-select";
import { UploadDrop } from "@/components/studio/upload-drop";
import { useCosts, useGenerations, useJobPoller, useModels, type Generation } from "@/components/studio/use-studio";

export const Route = createFileRoute("/_authenticated/video")({
  head: () => ({
    meta: [
      { title: "AI Video Generator — OMNIX AI" },
      { name: "description", content: "Create cinematic, realistic and anime AI videos from text or images, in 16:9 or 9:16." },
      { property: "og:title", content: "AI Video Generator — OMNIX AI" },
      { property: "og:description", content: "Text-to-video and image-to-video with background jobs." },
    ],
  }),
  component: VideoStudio,
});

const STYLES = [
  { value: "cinematic", label: "Cinematic" },
  { value: "realistic", label: "Realistic" },
  { value: "anime", label: "Anime" },
  { value: "animation", label: "Animation" },
  { value: "fantasy", label: "Fantasy" },
];
const PRESETS = [5, 10, 15, 25];

function VideoStudio() {
  const { data: account } = useAccount();
  const isOwner = !!account?.isOwner;
  const { models, defaultModel } = useModels("video");
  const { data: costs } = useCosts();
  const { data: gens } = useGenerations(["video"], 24);
  useJobPoller(gens);
  const qc = useQueryClient();
  const start = useServerFn(startVideo);

  const [mode, setMode] = useState<"text" | "image">("text");
  const [prompt, setPrompt] = useState("");
  const [style, setStyle] = useState("cinematic");
  const [aspect, setAspect] = useState<"16:9" | "9:16" | "1:1">("16:9");
  const [resolution, setResolution] = useState<"360p" | "720p" | "1080p">("720p");
  const [seconds, setSeconds] = useState(5);
  const [modelId, setModelId] = useState<string>();
  const [image, setImage] = useState<{ path: string; preview: string; type: string } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!modelId && defaultModel) setModelId(defaultModel.id);
  }, [defaultModel, modelId]);

  const cap = maxVideoSeconds(isOwner, account?.plan?.max_video_seconds);
  useEffect(() => {
    if (cap !== null && seconds > cap) setSeconds(cap);
  }, [cap, seconds]);

  const model = models.find((m) => m.id === (mode === "image" ? "google/gemini-omni-1.1-flash" : modelId));
  const isVeo = !!model?.id.startsWith("google/veo");
  const clips = useMemo(() => planClips(seconds, model?.max_clip_seconds ?? 8, isVeo ? [4, 6, 8] : undefined), [seconds, model, isVeo]);
  const cost = model?.credit_cost ?? (costs ? videoCost(seconds, costs) : 0);

  async function run(p = prompt, s = style, a = aspect, sec = seconds, res = resolution, m = modelId, img = image?.path ?? null) {
    if (!p.trim()) { toast.error("Describe the video you want."); return; }
    if (a === "1:1") { toast.error("Square video isn't supported by the connected video models."); return; }
    if (mode === "image" && !img) { toast.error("Upload a starting image."); return; }
    setLoading(true);
    try {
      await start({ data: { prompt: p, style: s, aspect: a, seconds: sec, resolution: res, modelId: m, imagePath: mode === "image" ? img : null, kind: "video" } });
      toast.success("Video job started. You can leave this page; it keeps running.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
      qc.invalidateQueries({ queryKey: ["generations"] });
      qc.invalidateQueries({ queryKey: ["account"] });
    }
  }
  const retry = (g: Generation) => {
    const pr = g.params as { aspect?: "16:9" | "9:16"; seconds?: number; resolution?: "360p" | "720p" | "1080p"; imagePath?: string | null };
    run(g.prompt, g.style ?? "cinematic", pr.aspect ?? "16:9", pr.seconds ?? 5, pr.resolution ?? "720p", g.model_id ?? modelId, pr.imagePath ?? null);
  };

  const sliderMax = cap ?? 60;

  return (
    <Page>
      <PageHeader eyebrow="Video Studio" title="AI Video Generator" description="Text-to-video and image-to-video. Jobs run in the background, so you can leave and come back." />
      <div className="grid gap-6 lg:grid-cols-[420px_1fr]">
        <div className="glass h-fit space-y-6 rounded-2xl p-5 lg:sticky lg:top-6">
          <Field label="Mode">
            <Chips value={mode} onChange={setMode} options={[{ value: "text", label: "Text to video" }, { value: "image", label: "Image to video" }]} />
          </Field>
          {mode === "image" && (
            <Field label="Starting image">
              <UploadDrop accept="image/png,image/jpeg,image/webp" label="Upload a PNG, JPG or WebP" value={image} onChange={setImage} maxMb={10} />
            </Field>
          )}
          <Field label="Prompt">
            <PromptBox value={prompt} onChange={setPrompt} kind="video" style={style} placeholder="Slow dolly shot through a neon-lit rainy alley, reflections shimmering on wet pavement…" />
          </Field>
          <Field label="Style"><Chips value={style} onChange={setStyle} options={STYLES} /></Field>
          <Field label="Aspect ratio">
            <Chips value={aspect} onChange={setAspect} options={[{ value: "16:9", label: "16:9 Landscape" }, { value: "9:16", label: "9:16 Vertical" }, { value: "1:1", label: "1:1 Square", disabled: true, hint: "Not supported by connected video models" }]} />
          </Field>
          <Field
            label="Duration"
            hint={cap === null ? <span className="flex items-center gap-1 text-cyan"><InfinityIcon className="size-3.5" /> Owner: no limit</span> : <span>Plan max {cap}s</span>}
          >
            <div className="flex items-center gap-3">
              <Slider value={[Math.min(seconds, sliderMax)]} min={1} max={sliderMax} step={1} onValueChange={(v) => setSeconds(v[0] ?? 1)} className="flex-1" />
              <Input type="number" value={seconds} min={1} max={cap ?? 600} onChange={(e) => setSeconds(Math.max(1, Math.min(cap ?? 600, Number(e.target.value) || 1)))} className="w-20 bg-background/50" />
            </div>
            <div className="flex flex-wrap gap-2">
              {PRESETS.filter((p) => cap === null || p <= cap).map((p) => (
                <button key={p} onClick={() => setSeconds(p)} className="rounded-md border border-border px-2 py-0.5 text-xs text-muted-foreground hover:text-foreground">{p}s</button>
              ))}
              {cap !== null && cap < 25 && <Link to="/plans" className="text-xs text-primary hover:underline">Upgrade for longer videos</Link>}
            </div>
          </Field>
          {mode === "text" && <Field label="Model"><ModelSelect models={models} value={modelId} onChange={setModelId} /></Field>}
          <Field label="Resolution">
            <Chips value={resolution} onChange={setResolution} options={[{ value: "360p", label: "360p" }, { value: "720p", label: "720p" }, { value: "1080p", label: "1080p" }]} />
          </Field>
          <div className="flex gap-2 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0 text-cyan" />
            <div className="space-y-1">
              {clips.length > 1 ? (
                <p>This model renders up to {model?.max_clip_seconds ?? 8}s per request, so your video is created as <b className="text-foreground">{clips.length} sequential clips</b> ({clips.map((c) => `${c}s`).join(" + ")}) that play back-to-back. Each clip downloads separately.</p>
              ) : (
                <p>Rendered as a single {clips[0]}s clip{isVeo && clips[0] !== seconds ? " (this model renders 4, 6 or 8 second clips)" : ""}.</p>
              )}
              {isVeo && <p>This model generates native audio with the video.</p>}
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 border-t pt-5">
            <CostPill cost={cost} isOwner={isOwner} />
            <Button variant="hero" size="lg" disabled={loading || !prompt.trim()} onClick={() => run()}>
              {loading ? <Loader2 className="animate-spin" /> : <Clapperboard />} Generate video
            </Button>
          </div>
        </div>

        <div className="space-y-4">
          {!gens?.length && (
            <div className="glass flex aspect-video flex-col items-center justify-center gap-3 rounded-2xl text-center">
              <Clapperboard className="size-10 text-cyan" />
              <p className="text-sm text-muted-foreground">Your videos will appear here. Generation usually takes 30 seconds to a few minutes per clip.</p>
            </div>
          )}
          <div className="grid gap-4 xl:grid-cols-2">
            {gens?.map((g) => <GenerationCard key={g.id} gen={g} onRetry={retry} />)}
          </div>
        </div>
      </div>
    </Page>
  );
}
