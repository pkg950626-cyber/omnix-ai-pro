import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Check, Crown } from "lucide-react";
import { Page, PageHeader, useSiteSettings } from "@/components/omnix/app-shell";
import { supabase } from "@/integrations/supabase/client";
import { useAccount } from "@/lib/auth";
import { formatCredits, formatPrice } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/plans")({
  head: () => ({
    meta: [
      { title: "Plans — OMNIX AI" },
      { name: "description", content: "Compare OMNIX AI Free, Starter, Pro and Ultra plans: credits, video length and limits." },
      { property: "og:title", content: "Plans — OMNIX AI" },
      { property: "og:description", content: "Choose the OMNIX AI plan that fits your creativity." },
    ],
  }),
  component: PlansPage,
});

function PlansPage() {
  const { data: account } = useAccount();
  const { data: settings } = useSiteSettings();
  const { data: plans } = useQuery({
    queryKey: ["plans"],
    queryFn: async () => {
      const { data, error } = await supabase.from("plans").select("*").eq("is_active", true).order("sort_order");
      if (error) throw error;
      return data;
    },
  });
  const current = account?.profile.plan_id;
  const contact = settings?.support_email;
  return (
    <Page>
      <PageHeader eyebrow="Plans" title="Choose your plan" description="Upgrades are activated by the OMNIX team. Request an upgrade and an owner will apply it to your account." />
      {account?.isOwner && (
        <div className="glass ring-signal flex items-center gap-3 rounded-2xl p-5">
          <Crown className="size-6 text-cyan" />
          <div><div className="font-medium">Owner account</div><div className="text-sm text-muted-foreground">Unlimited credits, unlimited generations and no duration caps. Plans don't apply to you.</div></div>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {plans?.map((p) => {
          const isCurrent = p.id === current && !account?.isOwner;
          return (
            <div key={p.id} className={cn("glass relative flex flex-col rounded-2xl p-6", isCurrent && "ring-signal shadow-violet")}>
              {isCurrent && <div className="absolute -top-3 left-6 rounded-full bg-primary-gradient px-3 py-0.5 text-xs font-medium text-primary-foreground">Current plan</div>}
              <h3 className="text-lg font-semibold">{p.name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>
              <div className="mt-5 flex items-baseline gap-1">
                <span className="font-display text-4xl font-semibold">{formatPrice(p.price_cents)}</span>
                {p.price_cents > 0 && <span className="text-sm text-muted-foreground">/month</span>}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-muted/60 p-2"><div className="text-muted-foreground">Credits</div><div className="font-semibold">{formatCredits(p.credits)}</div></div>
                <div className="rounded-lg bg-muted/60 p-2"><div className="text-muted-foreground">Max video</div><div className="font-semibold">{p.max_video_seconds}s</div></div>
                <div className="rounded-lg bg-muted/60 p-2"><div className="text-muted-foreground">Images/day</div><div className="font-semibold">{p.daily_image_limit}</div></div>
                <div className="rounded-lg bg-muted/60 p-2"><div className="text-muted-foreground">Videos/day</div><div className="font-semibold">{p.daily_video_limit}</div></div>
              </div>
              <ul className="mt-5 flex-1 space-y-2 text-sm">
                {(p.features as string[]).map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-cyan" />{f}</li>)}
              </ul>
              {!account?.isOwner && (
                isCurrent ? (
                  <Button variant="glass" disabled className="mt-6">Your plan</Button>
                ) : contact ? (
                  <Button asChild variant="hero" className="mt-6">
                    <a href={`mailto:${contact}?subject=${encodeURIComponent(`Upgrade to ${p.name}`)}&body=${encodeURIComponent(`Please upgrade my account (@${account?.profile.username}, ${account?.profile.email}) to the ${p.name} plan.`)}`}>Request {p.name}</a>
                  </Button>
                ) : (
                  <Button variant="glass" disabled className="mt-6" title="The owner hasn't set a support email yet">Ask an owner to upgrade you</Button>
                )
              )}
            </div>
          );
        })}
      </div>
    </Page>
  );
}
