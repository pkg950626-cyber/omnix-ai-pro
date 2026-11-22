import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import { toast } from "sonner";
import {
  ArrowUpRight, Code2, Copy, Download, FileText, ImagePlus, Languages, Loader2,
  MessageSquare, Mic, PenLine, Wand2, BookOpen, ListChecks, Lightbulb,
} from "lucide-react";
import { Page, PageHeader } from "@/components/omnix/app-shell";
import { MessageResponse } from "@/components/ai-elements/message";
import { Button } from "@/components/ui/button";
import { CostPill } from "@/components/studio/parts";
import { UploadDrop } from "@/components/studio/upload-drop";
import { downloadPath, useCosts, useSignedUrls } from "@/components/studio/use-studio";
import { useAccount, useRefreshAccount } from "@/lib/auth";
import { ALL_TOOLS, VOICES, type ToolDef } from "@/lib/tools-config";
import { enhanceImage, generateVoice, runTextTool } from "@/lib/tools.functions";
import { cn } from "@/lib/utils";

const searchSchema = z.object({
  tool: z.enum(["writer", "story", "code", "translate", "summarize", "prompt", "enhance", "voice"]).optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/tools")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "AI Tools — OMNIX AI" },
      { name: "description", content: "Write, translate, code, generate natural speech and enhance images with the OMNIX AI Tools Center." },
      { property: "og:title", content: "AI Tools — OMNIX AI" },
      { property: "og:description", content: "Writing, story, code, translation, summaries, prompts, voice and image enhancement in one place." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ToolsCenter,
});

const icons = {
  writer: PenLine, story: BookOpen, code: Code2, translate: Languages,
  summarize: ListChecks, prompt: Lightbulb, enhance: ImagePlus, voice: Mic,
};

const controlClass =
  "w-full rounded-xl border border-border bg-background/60 px-3 py-2.5 text-sm text-foreground outline-none transition focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50";

const modes = ["enhance", "upscale", "relight", "restore"] as const;
type EnhanceMode = (typeof modes)[number];
type Upload = { path: string; preview: string; type: string };

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function ToolsCenter() {
  const { tool: selectedId } = Route.useSearch();
  const navigate = Route.useNavigate();
  const selected = ALL_TOOLS.find((tool) => tool.id === selectedId);

  return (
    <Page>
      <PageHeader eyebrow="AI Tools Center" title="Every AI tool in one place" description="Choose a tool, give it your idea and get a real result in seconds." />

      <section aria-label="Choose an AI tool" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Link to="/chat" className="glass group flex items-start gap-4 rounded-2xl border border-border p-5 transition hover:border-primary/50">
          <span className="rounded-xl bg-primary/10 p-3 text-cyan"><MessageSquare className="size-5" /></span>
          <span className="flex-1">
            <span className="block text-sm font-semibold">AI Chat</span>
            <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">Ask anything, brainstorm and get answers with saved chats.</span>
          </span>
          <ArrowUpRight className="size-4 text-muted-foreground transition group-hover:text-cyan" />
        </Link>
        {ALL_TOOLS.map((tool) => {
          const Icon = icons[tool.id];
          const active = selectedId === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              aria-pressed={active}
              onClick={() => void navigate({ search: { tool: tool.id } })}
              className={cn(
                "glass group flex items-start gap-4 rounded-2xl border p-5 text-left transition hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active ? "border-primary/70 bg-primary/10 shadow-glow" : "border-border",
              )}
            >
              <span className="rounded-xl bg-primary/10 p-3 text-cyan"><Icon className="size-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{tool.name}</span>
                <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{tool.blurb}</span>
              </span>
              <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition group-hover:text-cyan" />
            </button>
          );
        })}
      </section>

      {selected ? (
        <ToolWorkspace key={selected.id} tool={selected} />
      ) : (
        <section className="glass flex min-h-56 flex-col items-center justify-center gap-3 rounded-2xl p-8 text-center">
          <Wand2 className="size-9 text-cyan" />
          <h2 className="text-lg font-semibold">Pick a tool to start</h2>
          <p className="max-w-md text-sm text-muted-foreground">Its workspace opens right here.</p>
        </section>
      )}
    </Page>
  );
}

function ToolWorkspace({ tool }: { tool: ToolDef }) {
  const runText = useServerFn(runTextTool);
  const runVoice = useServerFn(generateVoice);
  const runEnhance = useServerFn(enhanceImage);
  const refreshAccount = useRefreshAccount();
  const { data: account } = useAccount();
  const { data: costs } = useCosts();

  const [input, setInput] = useState("");
  const [options, setOptions] = useState<Record<string, string>>(() =>
    Object.fromEntries((tool.options ?? []).map((o) => [o.key, o.choices[0] ?? ""])),
  );
  const [voice, setVoice] = useState(VOICES[0] ?? "Kore");
  const [mode, setMode] = useState<EnhanceMode>("enhance");
  const [source, setSource] = useState<Upload | null>(null);
  const [before, setBefore] = useState<string>();
  const [text, setText] = useState("");
  const [outputPath, setOutputPath] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    const preview = source?.preview;
    return () => {
      if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
    };
  }, [source?.preview]);

  const isEnhance = tool.id === "enhance";
  const isVoice = tool.id === "voice";
  const limit = isVoice ? 3000 : 20000;
  const cost = costs?.[isEnhance ? "image" : isVoice ? "voice" : "tool"];
  const Icon = icons[tool.id];

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (isEnhance ? !source : !input.trim())) return;
    setBusy(true);
    setError(undefined);
    setText("");
    setOutputPath(undefined);
    setBefore(undefined);
    try {
      if (tool.id === "enhance") {
        if (!source) return;
        const generation = await runEnhance({ data: { sourcePath: source.path, mode } });
        const path = generation?.output_paths?.[0];
        if (!path) throw new Error("No enhanced image was returned.");
        setBefore(source.path);
        setOutputPath(path);
      } else if (tool.id === "voice") {
        const generation = await runVoice({ data: { text: input.trim(), voice } });
        const path = generation?.output_paths?.[0];
        if (!path) throw new Error("No audio was returned.");
        setOutputPath(path);
      } else {
        const result = await runText({ data: { tool: tool.id, input: input.trim(), options } });
        if (!result.text.trim()) throw new Error("No text was returned. Please try again.");
        setText(result.text);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
      void refreshAccount();
    }
  }

  return (
    <section aria-label={`${tool.name} workspace`} className="grid items-start gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
      <form onSubmit={run} className="glass space-y-6 rounded-2xl p-5">
        <div className="flex items-center gap-3 border-b border-border pb-5">
          <Icon className="size-5 text-cyan" />
          <div>
            <h2 className="font-semibold">{tool.name}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{tool.blurb}</p>
          </div>
        </div>

        <fieldset disabled={busy} className="space-y-5">
          {isEnhance ? (
            <>
              <div className="space-y-2">
                <p className="text-sm font-medium">Source image</p>
                <UploadDrop accept="image/png,image/jpeg,image/webp" label="Choose a PNG, JPG or WebP image" maxMb={20} value={source} onChange={setSource} />
              </div>
              <label className="block space-y-2">
                <span className="text-sm font-medium">Enhancement</span>
                <select className={controlClass} value={mode} onChange={(e) => setMode(e.target.value as EnhanceMode)}>
                  {modes.map((v) => <option key={v} value={v}>{v.charAt(0).toUpperCase() + v.slice(1)}</option>)}
                </select>
              </label>
            </>
          ) : (
            <label className="block space-y-2">
              <span className="text-sm font-medium">{tool.inputLabel}</span>
              <textarea className={cn(controlClass, "min-h-52 resize-y leading-relaxed")} value={input} onChange={(e) => setInput(e.target.value)} placeholder={tool.placeholder} maxLength={limit} required />
              <span className="block text-right text-xs text-muted-foreground">{input.length.toLocaleString()} / {limit.toLocaleString()}</span>
            </label>
          )}

          {tool.options?.map((option) => (
            <label key={option.key} className="block space-y-2">
              <span className="text-sm font-medium">{option.label}</span>
              <select className={controlClass} value={options[option.key]} onChange={(e) => setOptions((c) => ({ ...c, [option.key]: e.target.value }))}>
                {option.choices.map((choice) => <option key={choice} value={choice}>{choice}</option>)}
              </select>
            </label>
          ))}

          {isVoice && (
            <label className="block space-y-2">
              <span className="text-sm font-medium">Voice</span>
              <select className={controlClass} value={voice} onChange={(e) => setVoice(e.target.value)}>
                {VOICES.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </label>
          )}
        </fieldset>

        {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
          {cost !== undefined && <CostPill cost={cost} isOwner={!!account?.isOwner} />}
          <Button type="submit" variant="hero" disabled={busy || (isEnhance ? !source : !input.trim())}>
            {busy ? <Loader2 className="animate-spin" /> : <Wand2 />}
            {busy ? "Working…" : isEnhance ? "Enhance image" : isVoice ? "Generate voice" : "Run tool"}
          </Button>
        </div>
      </form>

      <div aria-busy={busy} className="glass min-w-0 overflow-hidden rounded-2xl">
        <div className="flex min-h-14 items-center justify-between gap-3 border-b border-border px-5 py-3">
          <h3 className="text-sm font-medium">Result</h3>
          {text && !busy && (
            <Button
              variant="glass"
              size="sm"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(text);
                  toast.success("Copied to clipboard");
                } catch {
                  toast.error("Could not copy. Please select the text manually.");
                }
              }}
            >
              <Copy className="size-4" /> Copy
            </Button>
          )}
        </div>
        {busy ? (
          <div role="status" className="flex min-h-80 flex-col items-center justify-center gap-4 p-8 text-center">
            <Loader2 className="size-8 animate-spin text-cyan" />
            <p className="text-sm text-muted-foreground">Creating your {isEnhance ? "enhanced image" : isVoice ? "voice recording" : "result"}…</p>
          </div>
        ) : text ? (
          <div className="min-w-0 overflow-x-auto p-5"><MessageResponse>{text}</MessageResponse></div>
        ) : outputPath ? (
          <MediaResult path={outputPath} before={before} voice={isVoice} />
        ) : (
          <div className="flex min-h-80 flex-col items-center justify-center gap-3 p-8 text-center">
            <FileText className="size-10 text-muted-foreground" />
            <p className="max-w-sm text-sm text-muted-foreground">
              {isEnhance ? "Upload an image and choose how to improve it." : "Your result will appear here."}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function MediaResult({ path, before, voice }: { path: string; before?: string | undefined; voice: boolean }) {
  const paths = before ? [before, path] : [path];
  const urls = useSignedUrls(paths);
  if (urls.isError) {
    return (
      <div role="alert" className="space-y-3 p-5">
        <p className="text-sm text-destructive">Your result was saved, but its preview could not be loaded.</p>
        <Button variant="glass" onClick={() => void urls.refetch()}>Retry preview</Button>
      </div>
    );
  }
  if (!urls.data) return <p role="status" className="p-5 text-sm text-muted-foreground">Loading…</p>;
  const outputUrl = urls.data[before ? 1 : 0];
  const name = voice ? "omnix-voice.wav" : "omnix-enhanced.png";
  return (
    <div className="space-y-5 p-5">
      {voice ? (
        <audio aria-label="Generated voice recording" controls src={outputUrl} className="w-full" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {before && (
            <figure className="space-y-2">
              <figcaption className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Before</figcaption>
              <img src={urls.data[0]} alt="Original uploaded image" className="aspect-square w-full rounded-xl bg-muted object-contain" />
            </figure>
          )}
          <figure className="space-y-2">
            <figcaption className="text-xs font-medium uppercase tracking-wider text-cyan">After</figcaption>
            <img src={outputUrl} alt="AI-enhanced image" className="aspect-square w-full rounded-xl bg-muted object-contain" />
          </figure>
        </div>
      )}
      <div className="flex justify-end">
        <Button variant="glass" onClick={() => void downloadPath(path, name).catch((e: unknown) => toast.error(errorMessage(e)))}>
          <Download className="size-4" /> Download {voice ? "audio" : "image"}
        </Button>
      </div>
    </div>
  );
}
