import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { FolderOpen } from "lucide-react";
import { Page, PageHeader } from "@/components/omnix/app-shell";
import { supabase } from "@/integrations/supabase/client";
import { Chips, GenerationCard } from "@/components/studio/parts";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/library")({
  head: () => ({
    meta: [
      { title: "My Library — OMNIX AI" },
      { name: "description", content: "Your saved AI images, videos, GIFs and voice clips." },
      { property: "og:title", content: "My Library — OMNIX AI" },
      { property: "og:description", content: "Everything you've created and saved." },
    ],
  }),
  component: Library,
});

type Filter = "all" | "image" | "video" | "gif" | "voice";

function Library() {
  const [filter, setFilter] = useState<Filter>("all");
  const { data: gens, isLoading } = useQuery({
    queryKey: ["generations", "library", filter],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      let q = supabase.from("generations").select("*").eq("user_id", u.user!.id).eq("status", "completed").eq("is_saved", true).order("created_at", { ascending: false }).limit(120);
      if (filter !== "all") q = q.eq("kind", filter);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
  });
  return (
    <Page>
      <PageHeader eyebrow="Library" title="My Library" description="Saved creations, private to you. Download, unsave or delete anytime." />
      <Chips value={filter} onChange={setFilter} options={[{ value: "all", label: "All" }, { value: "image", label: "Images" }, { value: "video", label: "Videos" }, { value: "gif", label: "GIFs" }, { value: "voice", label: "Voice" }]} />
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="aspect-square animate-shimmer rounded-2xl bg-muted" />)}</div>
      ) : !gens?.length ? (
        <div className="glass flex flex-col items-center gap-3 rounded-2xl py-16 text-center">
          <FolderOpen className="size-10 text-cyan" />
          <p className="text-sm text-muted-foreground">Nothing saved yet.</p>
          <div className="flex gap-2"><Button asChild variant="hero"><Link to="/image">Create an image</Link></Button><Button asChild variant="glass"><Link to="/video">Create a video</Link></Button></div>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{gens.map((g) => <GenerationCard key={g.id} gen={g} />)}</div>
      )}
    </Page>
  );
}
