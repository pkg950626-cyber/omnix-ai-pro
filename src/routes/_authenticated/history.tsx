import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { History as HistoryIcon } from "lucide-react";
import { Page, PageHeader } from "@/components/omnix/app-shell";
import { GenerationCard, useGifFinisher } from "@/components/studio/parts";
import { useGenerations, useJobPoller } from "@/components/studio/use-studio";

export const Route = createFileRoute("/_authenticated/history")({
  head: () => ({
    meta: [
      { title: "Generation History — OMNIX AI" },
      { name: "description", content: "Every image, video, GIF and voice job with status, credits and errors." },
      { property: "og:title", content: "Generation History — OMNIX AI" },
      { property: "og:description", content: "Track and retry your AI generation jobs." },
    ],
  }),
  component: HistoryPage,
});

function HistoryPage() {
  const { data: gens, isLoading } = useGenerations(["image", "video", "gif", "voice"], 100);
  useJobPoller(gens);
  const gifProgress = useGifFinisher(gens);
  const navigate = useNavigate();
  const counts = (gens ?? []).reduce<Record<string, number>>((a, g) => ({ ...a, [g.status]: (a[g.status] ?? 0) + 1 }), {});
  return (
    <Page>
      <PageHeader eyebrow="History" title="Generation history" description="Jobs keep running in the background; this page refreshes their status automatically." />
      <div className="flex flex-wrap gap-3 text-sm">
        {["processing", "completed", "failed", "cancelled"].map((s) => (
          <div key={s} className="glass rounded-xl px-4 py-2"><span className="capitalize text-muted-foreground">{s}</span> <span className="ml-2 font-display font-semibold">{counts[s] ?? 0}</span></div>
        ))}
      </div>
      {isLoading ? null : !gens?.length ? (
        <div className="glass flex flex-col items-center gap-3 rounded-2xl py-16 text-center"><HistoryIcon className="size-10 text-cyan" /><p className="text-sm text-muted-foreground">No generations yet.</p></div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {gens.map((g) => (
            <div key={g.id}>
              <div className="mb-1.5 px-1 text-xs uppercase tracking-wider text-muted-foreground">{g.kind}</div>
              <GenerationCard gen={g} gifProgress={gifProgress[g.id]} onRetry={(x) => navigate({ to: x.kind === "video" ? "/video" : x.kind === "gif" ? "/gif" : "/image" })} />
            </div>
          ))}
        </div>
      )}
    </Page>
  );
}
