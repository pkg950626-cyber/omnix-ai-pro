import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, ImagePlus } from "lucide-react";
import { Page, PageHeader } from "@/components/omnix/app-shell";
import { Button } from "@/components/ui/button";
import { useAccount } from "@/lib/auth";
import { generateImages } from "@/lib/studio.functions";
import { Chips, CostPill, Field, GenerationCard, GeneratingState } from "@/components/studio/parts";
import { PromptBox } from "@/components/studio/prompt-box";
import { ModelSelect } from "@/components/studio/model-select";
import { useCosts, useGenerations, useModels, type Generation } from "@/components/studio/use-studio";

export const Route = createFileRoute("/_authenticated/image")({
  head: () => ({
    meta: [
      { title: "AI Image Generator — OMNIX AI" },
      { name: "description", content: "Generate realistic, anime, cinematic, 3D and cyberpunk images from text with OMNIX AI." },
      { property: "og:title", content: "AI Image Generator — OMNIX AI" },
      { property: "og:description", content: "Text-to-image in every style." },
    ],
  }),
  component: ImageStudio,
});

const STYLES = [
  { value: "realistic", label: "Realistic photo" },
  { value: "anime", label: "Anime" },
  { value: "cartoon", label: "Cartoon" },
  { value: "cinematic", label: "Cinematic" },
  { value: "fantasy", label: "Fantasy" },
  { value: "3d", label: "3D" },
  { value: "digital", label: "Digital art" },
  { value: "cyberpunk", label: "Cyberpunk" },
];

type Aspect = "square" | "portrait" | "landscape";
type Quality = "low" | "medium" | "high";

function ImageStudio() {
  const { data: account } = useAccount();
  const { models, defaultModel } = useModels("image");
  const { data: costs } = useCosts();
  const { data: gens } = useGenerations(["image"], 24);
  const qc = useQueryClient();
  const gen = useServerFn(generateImages);

  const [prompt, setPrompt] = useState("");
  const [style, setStyle] = useState("realistic");
  const [aspect, setAspect] = useState<Aspect>("square");
  const [quality, setQuality] = useState<Quality>("medium");
  const [count, setCount] = useState("1");
  const [modelId, setModelId] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [latest, setLatest] = useState<Generation | null>(null);

  useEffect(() => {
    if (!modelId && defaultModel) setModelId(defaultModel.id);
  }, [defaultModel, modelId]);

  const model = models.find((m) => m.id === modelId);
  const unit = model?.credit_cost ?? costs?.["image"] ?? 10;
  const cost = unit * Number(count);

  async function run(p = prompt, s = style, a = aspect, q = quality, c = Number(count), m = modelId) {
    if (!p.trim()) { toast.error("Describe the image you want."); return; }
    setLoading(true);
    setLatest(null);
    try {
      const g = await gen({ data: { prompt: p, style: s, aspect: a, quality: q, count: c, modelId: m } });
      setLatest(g);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
      qc.invalidateQueries({ queryKey: ["generations"] });
      qc.invalidateQueries({ queryKey: ["account"] });
    }
  }

  const retry = (g: Generation) => {
    const pr = g.params as { aspect?: Aspect; quality?: Quality; count?: number };
    run(g.prompt, g.style ?? "realistic", pr.aspect ?? "square", pr.quality ?? "medium", pr.count ?? 1, g.model_id ?? modelId);
  };

  return (
    <Page>
      <PageHeader eyebrow="Image Studio" title="AI Image Generator" description="Describe anything. Pick a style and format. OMNIX renders it with real AI models." />
      <div className="grid gap-6 lg:grid-cols-[400px_1fr]">
        <div className="glass h-fit space-y-6 rounded-2xl p-5 lg:sticky lg:top-6">
          <Field label="Prompt">
            <PromptBox value={prompt} onChange={setPrompt} kind="image" style={style} placeholder="A lone astronaut walking through a field of bioluminescent flowers at dusk…" />
          </Field>
          <Field label="Style"><Chips value={style} onChange={setStyle} options={STYLES} /></Field>
          <Field label="Format">
            <Chips value={aspect} onChange={setAspect} options={[{ value: "square", label: "Square 1:1" }, { value: "portrait", label: "Portrait 2:3" }, { value: "landscape", label: "Landscape 3:2" }]} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Quality">
              <Chips value={quality} onChange={setQuality} disabled={modelId !== "openai/gpt-image-2.5-sunburst"} options={[{ value: "low", label: "Draft" }, { value: "medium", label: "Standard" }, { value: "high", label: "High" }]} />
            </Field>
            <Field label="Images">
              <Chips value={count} onChange={setCount} options={["1", "2", "3", "4"].map((v) => ({ value: v, label: v }))} />
            </Field>
          </div>
          <Field label="Model"><ModelSelect models={models} value={modelId} onChange={setModelId} /></Field>
          <div className="flex items-center justify-between gap-3 border-t pt-5">
            <CostPill cost={cost} isOwner={!!account?.isOwner} />
            <Button variant="hero" size="lg" disabled={loading || !prompt.trim()} onClick={() => run()}>
              {loading ? <Loader2 className="animate-spin" /> : <ImagePlus />} Generate
            </Button>
          </div>
        </div>

        <div className="space-y-6">
          {loading && <GeneratingState label={`Rendering ${count} image${count === "1" ? "" : "s"}… this usually takes 10–40 seconds`} />}
          {!loading && latest && <GenerationCard gen={latest} onRetry={retry} />}
          {!loading && !latest && !gens?.length && (
            <div className="glass flex aspect-video flex-col items-center justify-center gap-3 rounded-2xl text-center">
              <ImagePlus className="size-10 text-cyan" />
              <p className="text-sm text-muted-foreground">Your images will appear here.</p>
            </div>
          )}
          {!!gens?.length && (
            <div>
              <h2 className="mb-3 text-sm font-medium text-muted-foreground">Recent images</h2>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {gens.filter((g) => g.id !== latest?.id).map((g) => <GenerationCard key={g.id} gen={g} onRetry={retry} compact />)}
              </div>
            </div>
          )}
        </div>
      </div>
    </Page>
  );
}
