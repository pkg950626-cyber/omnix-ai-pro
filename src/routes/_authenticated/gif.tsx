import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Film } from "lucide-react";
import { Page, PageHeader } from "@/components/omnix/app-shell";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useAccount } from "@/lib/auth";
import { createGifJob } from "@/lib/studio.functions";
import { Chips, CostPill, Field, GenerationCard, useGifFinisher } from "@/components/studio/parts";
import { PromptBox } from "@/components/studio/prompt-box";
import { UploadDrop } from "@/components/studio/upload-drop";
import { useCosts, useGenerations, useJobPoller, type Generation } from "@/components/studio/use-studio";

export const Route = createFileRoute("/_authenticated/gif")({
  head: () => ({
    meta: [
      { title: "AI GIF Generator — OMNIX AI" },
      { name: "description", content: "Turn text prompts, images or your own videos into animated GIFs with OMNIX AI." },
      { property: "og:title", content: "AI GIF Generator — OMNIX AI" },
      { property: "og:description", content: "Text, image and video to animated GIF." },
    ],
  }),
  component: GifStudio,
});

const STYLES = [
  { value: "cartoon", label: "Cartoon" },
  { value: "anime", label: "Anime" },
  { value: "realistic", label: "Realistic" },
  { value: "3d", label: "3D" },
  { value: "cyberpunk", label: "Cyberpunk" },
];

function GifStudio() {
  const { data: account } = useAccount();
  const { data: costs } = useCosts();
  const { data: gens } = useGenerations(["gif"], 24);
  useJobPoller(gens);
  const gifProgress = useGifFinisher(gens);
  const qc = useQueryClient();
  const create = useServerFn(createGifJob);

  const [mode, setMode] = useState<"text" | "image" | "video">("text");
  const [prompt, setPrompt] = useState("");
  const [style, setStyle] = useState("cartoon");
  const [seconds, setSeconds] = useState(3);
  const [fps, setFps] = useState(12);
  const [width, setWidth] = useState("480");
  const [speed, setSpeed] = useState("1");
  const [source, setSource] = useState<{ path: string; preview: string; type: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const cost = mode === "video" ? 0 : (costs?.["gif"] ?? 20);

  async function run() {
    if (mode !== "video" && !prompt.trim()) { toast.error("Describe the animation."); return; }
    if (mode !== "text" && !source) { toast.error(mode === "image" ? "Upload an image." : "Upload a video."); return; }
    setLoading(true);
    try {
      await create({ data: { mode, prompt, style, seconds, aspect: "16:9", sourcePath: source?.path ?? null, gif: { fps, width: Number(width), speed: Number(speed) } } });
      toast.success(mode === "video" ? "Converting your video to GIF…" : "Animation started. It becomes a GIF automatically when ready.");
      setSource(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
      qc.invalidateQueries({ queryKey: ["generations"] });
      qc.invalidateQueries({ queryKey: ["account"] });
    }
  }

  const retry = (g: Generation) => {
    setPrompt(g.prompt);
    if (g.style) setStyle(g.style);
    toast.info("Settings restored. Press Create GIF to run again.");
  };

  return (
    <Page>
      <PageHeader eyebrow="GIF Forge" title="AI GIF Generator" description="Text and image modes animate with the AI video model, then encode a real looping GIF. Video mode converts your own clip." />
      <div className="grid gap-6 lg:grid-cols-[400px_1fr]">
        <div className="glass h-fit space-y-6 rounded-2xl p-5 lg:sticky lg:top-6">
          <Field label="Source">
            <Chips value={mode} onChange={(v) => { setMode(v); setSource(null); }} options={[{ value: "text", label: "Text to GIF" }, { value: "image", label: "Image to GIF" }, { value: "video", label: "Video to GIF" }]} />
          </Field>
          {mode !== "text" && (
            <Field label={mode === "image" ? "Image" : "Video"}>
              <UploadDrop
                accept={mode === "image" ? "image/png,image/jpeg,image/webp" : "video/mp4,video/webm,video/quicktime"}
                label={mode === "image" ? "Upload an image to animate" : "Upload a video (MP4, WebM, MOV)"}
                value={source}
                onChange={setSource}
                maxMb={mode === "image" ? 10 : 60}
              />
            </Field>
          )}
          {mode !== "video" && (
            <>
              <Field label="Animation prompt">
                <PromptBox value={prompt} onChange={setPrompt} kind="gif" style={style} placeholder="A cute robot waving hello, looping animation…" />
              </Field>
              <Field label="Style"><Chips value={style} onChange={setStyle} options={STYLES} /></Field>
            </>
          )}
          <Field label="GIF length" hint={`${seconds}s`}>
            <Slider value={[seconds]} min={2} max={8} step={1} onValueChange={(v) => setSeconds(v[0] ?? 3)} />
          </Field>
          <Field label="Frame rate" hint={`${fps} fps`}>
            <Slider value={[fps]} min={6} max={24} step={1} onValueChange={(v) => setFps(v[0] ?? 12)} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Width"><Chips value={width} onChange={setWidth} options={[{ value: "320", label: "320" }, { value: "480", label: "480" }, { value: "640", label: "640" }]} /></Field>
            <Field label="Speed"><Chips value={speed} onChange={setSpeed} options={[{ value: "0.5", label: "0.5×" }, { value: "1", label: "1×" }, { value: "2", label: "2×" }]} /></Field>
          </div>
          <div className="flex items-center justify-between gap-3 border-t pt-5">
            {mode === "video" ? <span className="text-xs text-muted-foreground">Converting your own video is free</span> : <CostPill cost={cost} isOwner={!!account?.isOwner} />}
            <Button variant="hero" size="lg" disabled={loading} onClick={run}>
              {loading ? <Loader2 className="animate-spin" /> : <Film />} Create GIF
            </Button>
          </div>
        </div>
        <div className="space-y-4">
          {!gens?.length && (
            <div className="glass flex aspect-video flex-col items-center justify-center gap-3 rounded-2xl text-center">
              <Film className="size-10 text-cyan" />
              <p className="text-sm text-muted-foreground">Your GIFs will appear here. Keep this tab open while a GIF is being encoded.</p>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {gens?.map((g) => <GenerationCard key={g.id} gen={g} onRetry={retry} gifProgress={gifProgress[g.id]} />)}
          </div>
        </div>
      </div>
    </Page>
  );
}
