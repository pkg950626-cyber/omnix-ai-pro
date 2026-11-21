import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight, MessageSquare, Image as ImageIcon, Clapperboard, Film, Wrench, ShieldCheck, Zap, Layers, Check } from "lucide-react";
import { OmnixLogo } from "@/components/omnix/logo";
import { Button } from "@/components/ui/button";
import { publicSiteQuery } from "@/lib/queries";
import { formatCredits, formatPrice } from "@/lib/format";
import { useAuth } from "@/lib/auth";
import core from "@/assets/omnix-core.jpg";

export const Route = createFileRoute("/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(publicSiteQuery),
  head: () => ({
    meta: [
      { title: "OMNIX AI — Chat, Image, Video & GIF Generation Platform" },
      { name: "description", content: "One premium AI studio for chat, image generation, video generation, GIFs and a full suite of AI tools. Start free with 100 credits." },
      { property: "og:title", content: "OMNIX AI — One intelligence. Every medium." },
      { property: "og:description", content: "Chat, images, video, GIFs and AI tools in one premium studio." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const FEATURES = [
  { icon: MessageSquare, title: "OMNIX Chat", body: "Streaming answers, multiple models, file understanding and saved conversations." },
  { icon: ImageIcon, title: "Image Studio", body: "Photoreal, anime, cinematic, 3D and more, in square, portrait or landscape." },
  { icon: Clapperboard, title: "Video Studio", body: "Text-to-video and image-to-video in 16:9 or 9:16, with background jobs you can leave and return to." },
  { icon: Film, title: "GIF Forge", body: "Turn prompts, images or your own videos into real animated GIFs." },
  { icon: Wrench, title: "AI Toolkit", body: "Writer, storyteller, coder, translator, summarizer, prompt builder, voice and more." },
  { icon: ShieldCheck, title: "Your data, private", body: "Everything you create stays in your own private library." },
];

function Landing() {
  const { data } = useSuspenseQuery(publicSiteQuery);
  const { user } = useAuth();
  const s = data.settings;
  const cta = user ? { to: "/dashboard" as const, label: "Open your studio" } : { to: "/auth" as const, label: "Start free" };

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="omnix-aurora"><div className="omnix-grid" /></div>

      {s?.banner_enabled && s.banner_text && (
        <div className="bg-signal px-4 py-2 text-center text-sm font-medium text-primary-foreground">{s.banner_text}</div>
      )}

      <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 md:px-8">
        <OmnixLogo name={s?.site_name ?? "OMNIX AI"} />
        <nav className="hidden items-center gap-8 text-sm text-muted-foreground md:flex">
          <a href="#features" className="hover:text-foreground">Features</a>
          <a href="#pricing" className="hover:text-foreground">Pricing</a>
        </nav>
        <div className="flex items-center gap-2">
          {!user && <Button asChild variant="ghost"><Link to="/auth">Sign in</Link></Button>}
          <Button asChild variant="hero"><Link to={cta.to} {...(user ? {} : { search: { mode: "signup" as const } })}>{cta.label}</Link></Button>
        </div>
      </header>

      <section className="mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 pt-10 md:px-8 lg:grid-cols-[1.1fr_1fr] lg:pt-16">
        <div className="animate-in fade-in slide-in-from-bottom-6 duration-700">
          <div className="glass inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs text-muted-foreground">
            <span className="relative flex size-2"><span className="absolute inline-flex size-full rounded-full bg-cyan animate-pulse-ring" /><span className="relative inline-flex size-2 rounded-full bg-cyan" /></span>
            {s?.tagline ?? "One intelligence. Every medium."}
          </div>
          <h1 className="mt-6 text-4xl font-semibold leading-[1.05] md:text-6xl">
            {(s?.hero_title ?? "Create anything with OMNIX AI").split(" ").slice(0, -2).join(" ")}{" "}
            <span className="text-signal">{(s?.hero_title ?? "with OMNIX AI").split(" ").slice(-2).join(" ")}</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">{s?.hero_subtitle}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild variant="hero" size="lg"><Link to={cta.to} {...(user ? {} : { search: { mode: "signup" as const } })}>{cta.label} <ArrowRight /></Link></Button>
            <Button asChild variant="glass" size="lg"><a href="#pricing">See plans</a></Button>
          </div>
          <div className="mt-10 flex flex-wrap gap-6 text-sm text-muted-foreground">
            <span className="flex items-center gap-2"><Zap className="size-4 text-cyan" /> {formatCredits(s?.starting_credits ?? 100)} free credits</span>
            <span className="flex items-center gap-2"><Layers className="size-4 text-electric" /> Chat, image, video, GIF</span>
          </div>
        </div>
        <div className="relative mx-auto w-full max-w-lg">
          <div className="absolute -inset-10 rounded-full bg-primary-gradient opacity-25 blur-3xl" />
          <img src={core} alt="Glowing OMNIX AI core of light" className="animate-float relative aspect-square w-full rounded-[2.5rem] object-cover shadow-violet" width={1280} height={1280} />
        </div>
      </section>

      <section id="features" className="mx-auto max-w-7xl px-5 py-16 md:px-8">
        <div className="max-w-2xl">
          <div className="text-xs font-medium uppercase tracking-[0.2em] text-cyan">The studio</div>
          <h2 className="mt-3 text-3xl font-semibold md:text-4xl">Every creative medium, one intelligence</h2>
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="glass group rounded-2xl p-6 transition hover:-translate-y-1 hover:shadow-glow">
              <div className="grid size-11 place-items-center rounded-xl bg-primary-gradient shadow-glow"><f.icon className="size-5 text-primary-foreground" /></div>
              <h3 className="mt-5 text-lg font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="pricing" className="mx-auto max-w-7xl px-5 py-16 md:px-8">
        <div className="max-w-2xl">
          <div className="text-xs font-medium uppercase tracking-[0.2em] text-cyan">Plans</div>
          <h2 className="mt-3 text-3xl font-semibold md:text-4xl">Scale from curious to cinematic</h2>
        </div>
        <div className="mt-10 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {data.plans.map((p) => {
            const featured = p.id === "pro";
            return (
              <div key={p.id} className={`glass relative flex flex-col rounded-2xl p-6 ${featured ? "ring-signal shadow-violet" : ""}`}>
                {featured && <div className="absolute -top-3 left-6 rounded-full bg-primary-gradient px-3 py-0.5 text-xs font-medium text-primary-foreground">Most popular</div>}
                <h3 className="text-lg font-semibold">{p.name}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>
                <div className="mt-5 flex items-baseline gap-1">
                  <span className="font-display text-4xl font-semibold">{formatPrice(p.price_cents)}</span>
                  {p.price_cents > 0 && <span className="text-sm text-muted-foreground">/month</span>}
                </div>
                <ul className="mt-6 flex-1 space-y-2.5 text-sm">
                  {(p.features as string[]).map((f) => (
                    <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-cyan" />{f}</li>
                  ))}
                </ul>
                <Button asChild variant={featured ? "hero" : "glass"} className="mt-6">
                  <Link to={user ? "/plans" : "/auth"} {...(user ? {} : { search: { mode: "signup" as const } })}>{p.price_cents === 0 ? "Start free" : `Choose ${p.name}`}</Link>
                </Button>
              </div>
            );
          })}
        </div>
      </section>

      <footer className="mx-auto mt-10 flex max-w-7xl flex-col items-center justify-between gap-4 border-t px-5 py-8 text-sm text-muted-foreground md:flex-row md:px-8">
        <OmnixLogo name={s?.site_name ?? "OMNIX AI"} />
        <div className="flex flex-wrap items-center gap-5">
          {((s?.support_links ?? []) as { label: string; url: string }[]).map((l) => (
            <a key={l.url} href={l.url} target="_blank" rel="noreferrer" className="hover:text-foreground">{l.label}</a>
          ))}
          {s?.support_email && <a href={`mailto:${s.support_email}`} className="hover:text-foreground">{s.support_email}</a>}
        </div>
        <div>{s?.footer_text}</div>
      </footer>
    </div>
  );
}
