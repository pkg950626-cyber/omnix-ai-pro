import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { MessageSquare, Image as ImageIcon, Clapperboard, Film, Wrench, ArrowRight, Coins, Gem, Megaphone } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { Page } from "@/components/omnix/app-shell";
import { supabase } from "@/integrations/supabase/client";
import { useAccount } from "@/lib/auth";
import { formatCredits, relativeTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { GenerationCard } from "@/components/studio/parts";
import { useGenerations } from "@/components/studio/use-studio";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — OMNIX AI" },
      { name: "description", content: "Your OMNIX AI home: plan, credits, recent chats and creations." },
      { property: "og:title", content: "Dashboard — OMNIX AI" },
      { property: "og:description", content: "Your OMNIX AI home base." },
    ],
  }),
  component: Dashboard,
});

const SHORTCUTS = [
  { to: "/chat", label: "AI Chat", icon: MessageSquare, body: "Ask anything" },
  { to: "/image", label: "Image", icon: ImageIcon, body: "Text to image" },
  { to: "/video", label: "Video", icon: Clapperboard, body: "Text & image to video" },
  { to: "/gif", label: "GIF", icon: Film, body: "Animated loops" },
  { to: "/tools", label: "AI Tools", icon: Wrench, body: "Write, translate, voice" },
] as const;

function Dashboard() {
  const { data: account } = useAccount();
  const p = account?.profile;
  const { data: gens } = useGenerations(["image", "video", "gif"], 6);
  const { data: extra } = useQuery({
    queryKey: ["dashboard", p?.id],
    enabled: !!p,
    queryFn: async () => {
      const since = new Date(Date.now() - 14 * 86400_000).toISOString();
      const [chats, tx, counts, ann] = await Promise.all([
        supabase.from("conversations").select("id, title, updated_at").eq("user_id", p!.id).order("updated_at", { ascending: false }).limit(5),
        supabase.from("credit_transactions").select("amount, created_at").eq("user_id", p!.id).lt("amount", 0).gte("created_at", since),
        Promise.all(["image", "video", "gif"].map((k) => supabase.from("generations").select("id", { count: "exact", head: true }).eq("user_id", p!.id).eq("kind", k).eq("status", "completed"))),
        supabase.from("announcements").select("*").eq("is_active", true).order("created_at", { ascending: false }).limit(2),
      ]);
      const days: { day: string; used: number }[] = [];
      for (let i = 13; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400_000);
        const key = d.toISOString().slice(0, 10);
        days.push({ day: key.slice(5), used: (tx.data ?? []).filter((t) => t.created_at.startsWith(key)).reduce((a, t) => a - t.amount, 0) });
      }
      return { chats: chats.data ?? [], usage: days, counts: counts.map((c) => c.count ?? 0), announcements: ann.data ?? [] };
    },
  });
  const used14 = extra?.usage.reduce((a, d) => a + d.used, 0) ?? 0;

  return (
    <Page>
      <div className="flex flex-col gap-2">
        <div className="text-xs font-medium uppercase tracking-[0.2em] text-cyan">Dashboard</div>
        <h1 className="text-3xl font-semibold md:text-4xl">Welcome back, <span className="text-signal">{p?.display_name ?? p?.username}</span></h1>
      </div>

      {extra?.announcements.map((a) => (
        <div key={a.id} className="glass flex gap-3 rounded-2xl p-4">
          <Megaphone className="mt-0.5 size-5 shrink-0 text-cyan" />
          <div><div className="font-medium">{a.title}</div>{a.body && <div className="text-sm text-muted-foreground">{a.body}</div>}</div>
        </div>
      ))}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="glass ring-signal rounded-2xl p-5">
          <div className="flex items-center gap-2 text-sm text-muted-foreground"><Coins className="size-4 text-cyan" /> Credits remaining</div>
          <div className="mt-2 font-display text-3xl font-semibold">{account?.isOwner ? <span className="text-signal">Unlimited</span> : formatCredits(p?.credits)}</div>
          <Link to="/credits" className="mt-2 inline-flex items-center gap-1 text-xs text-primary hover:underline">Transactions <ArrowRight className="size-3" /></Link>
        </div>
        <div className="glass rounded-2xl p-5">
          <div className="flex items-center gap-2 text-sm text-muted-foreground"><Gem className="size-4 text-violet" /> Current plan</div>
          <div className="mt-2 font-display text-3xl font-semibold">{account?.isOwner ? "Owner" : account?.plan?.name}</div>
          <div className="mt-2 text-xs text-muted-foreground">{account?.isOwner ? "No limits" : `Videos up to ${account?.plan?.max_video_seconds}s`}</div>
        </div>
        <div className="glass rounded-2xl p-5 md:col-span-2">
          <div className="flex items-center justify-between text-sm text-muted-foreground"><span>Credit usage · last 14 days</span><span className="font-medium text-foreground">{formatCredits(used14)}</span></div>
          <div className="mt-2 h-20">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={extra?.usage ?? []}>
                <defs><linearGradient id="u" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--electric)" stopOpacity={0.6} /><stop offset="1" stopColor="var(--electric)" stopOpacity={0} /></linearGradient></defs>
                <XAxis dataKey="day" hide />
                <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12 }} />
                <Area type="monotone" dataKey="used" stroke="var(--cyan)" fill="url(#u)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {SHORTCUTS.map((s) => (
          <Link key={s.to} to={s.to} className="glass group rounded-2xl p-4 transition hover:-translate-y-0.5 hover:shadow-glow">
            <div className="grid size-10 place-items-center rounded-xl bg-primary-gradient"><s.icon className="size-5 text-primary-foreground" /></div>
            <div className="mt-3 font-medium">{s.label}</div>
            <div className="text-xs text-muted-foreground">{s.body}</div>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
        <div className="glass rounded-2xl p-5">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Recent chats</h2><Link to="/chat" className="text-xs text-primary hover:underline">New chat</Link></div>
          <div className="space-y-1">
            {extra?.chats.map((c) => (
              <Link key={c.id} to="/chat/$threadId" params={{ threadId: c.id }} className="flex items-center justify-between rounded-lg px-2 py-2 text-sm transition hover:bg-muted/60">
                <span className="truncate">{c.title}</span><span className="ml-2 shrink-0 text-xs text-muted-foreground">{relativeTime(c.updated_at)}</span>
              </Link>
            ))}
            {!extra?.chats.length && <p className="py-4 text-sm text-muted-foreground">No conversations yet.</p>}
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2 text-center text-xs">
            {["Images", "Videos", "GIFs"].map((l, i) => (
              <div key={l} className="rounded-xl bg-muted/60 p-3"><div className="font-display text-xl font-semibold">{extra?.counts[i] ?? 0}</div><div className="text-muted-foreground">{l}</div></div>
            ))}
          </div>
        </div>
        <div>
          <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Recent creations</h2><Link to="/library" className="text-xs text-primary hover:underline">Open library</Link></div>
          {gens?.length ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{gens.map((g) => <GenerationCard key={g.id} gen={g} compact />)}</div>
          ) : (
            <div className="glass flex flex-col items-center gap-3 rounded-2xl py-12 text-center text-sm text-muted-foreground">
              Nothing created yet.
              <Button asChild variant="hero"><Link to="/image">Generate your first image</Link></Button>
            </div>
          )}
        </div>
      </div>

      {!account?.isOwner && account?.plan?.tier !== undefined && account.plan.tier < 3 && (
        <div className="glass ring-signal flex flex-col items-start justify-between gap-4 rounded-2xl p-6 md:flex-row md:items-center">
          <div><h2 className="text-lg font-semibold">Unlock longer videos and premium models</h2><p className="text-sm text-muted-foreground">Ultra includes 15,000 credits and videos up to 25 seconds.</p></div>
          <Button asChild variant="hero"><Link to="/plans">Upgrade plan</Link></Button>
        </div>
      )}
    </Page>
  );
}
