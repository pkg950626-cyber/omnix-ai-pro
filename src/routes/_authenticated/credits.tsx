import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Coins, ArrowDownRight, ArrowUpRight } from "lucide-react";
import { Page, PageHeader } from "@/components/omnix/app-shell";
import { supabase } from "@/integrations/supabase/client";
import { useAccount } from "@/lib/auth";
import { formatCredits, formatDate } from "@/lib/format";
import { useCosts } from "@/components/studio/use-studio";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/credits")({
  head: () => ({
    meta: [
      { title: "Credits — OMNIX AI" },
      { name: "description", content: "Your OMNIX AI credit balance, costs and full transaction history." },
      { property: "og:title", content: "Credits — OMNIX AI" },
      { property: "og:description", content: "Balance and credit transactions." },
    ],
  }),
  component: CreditsPage,
});

const COST_LABELS: [string, string][] = [["chat", "AI chat message"], ["tool", "AI tool run"], ["image", "Image"], ["gif", "GIF"], ["voice", "Voice"], ["video_5", "Video up to 5s"], ["video_10", "Video up to 10s"], ["video_15", "Video up to 15s"], ["video_25", "Video up to 25s"]];

function CreditsPage() {
  const { data: account } = useAccount();
  const { data: costs } = useCosts();
  const { data: tx } = useQuery({
    queryKey: ["account", "transactions"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const { data, error } = await supabase.from("credit_transactions").select("*").eq("user_id", u.user!.id).order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      return data;
    },
  });
  const spent = (tx ?? []).filter((t) => t.amount < 0).reduce((a, t) => a - t.amount, 0);
  return (
    <Page>
      <PageHeader eyebrow="Credits" title="Credits" description="Credits are deducted automatically when a generation starts and refunded if it fails." actions={<Button asChild variant="hero"><Link to="/plans">Get more credits</Link></Button>} />
      <div className="grid gap-4 md:grid-cols-3">
        <div className="glass ring-signal rounded-2xl p-6">
          <div className="flex items-center gap-2 text-sm text-muted-foreground"><Coins className="size-4 text-cyan" /> Balance</div>
          <div className="mt-2 font-display text-4xl font-semibold">{account?.isOwner ? <span className="text-signal">Unlimited</span> : formatCredits(account?.profile.credits)}</div>
          <div className="mt-1 text-xs text-muted-foreground">{account?.isOwner ? "Owner accounts are exempt from credits" : `${account?.plan?.name ?? ""} plan`}</div>
        </div>
        <div className="glass rounded-2xl p-6">
          <div className="text-sm text-muted-foreground">Credits used (shown history)</div>
          <div className="mt-2 font-display text-4xl font-semibold">{formatCredits(spent)}</div>
        </div>
        <div className="glass rounded-2xl p-6">
          <div className="mb-3 text-sm text-muted-foreground">Current costs</div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
            {COST_LABELS.map(([k, l]) => (
              <div key={k} className="flex justify-between"><span className="text-muted-foreground">{l}</span><span>{costs?.[k] ?? "—"}</span></div>
            ))}
          </div>
        </div>
      </div>
      <div className="glass overflow-hidden rounded-2xl">
        <div className="border-b px-5 py-4 font-medium">Transactions</div>
        <div className="divide-y divide-border">
          {(tx ?? []).map((t) => (
            <div key={t.id} className="flex items-center gap-4 px-5 py-3 text-sm">
              <div className={cn("grid size-8 place-items-center rounded-full", t.amount < 0 ? "bg-muted" : "bg-success/15")}>
                {t.amount < 0 ? <ArrowDownRight className="size-4 text-muted-foreground" /> : <ArrowUpRight className="size-4 text-success" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate">{t.description || t.kind}</div>
                <div className="text-xs capitalize text-muted-foreground">{t.kind} · {formatDate(t.created_at)}</div>
              </div>
              <div className={cn("font-display font-semibold", t.amount < 0 ? "text-foreground" : "text-success")}>{t.amount > 0 ? "+" : ""}{formatCredits(t.amount)}</div>
              <div className="hidden w-24 text-right text-xs text-muted-foreground sm:block">bal {formatCredits(t.balance_after)}</div>
            </div>
          ))}
          {!tx?.length && <div className="px-5 py-10 text-center text-sm text-muted-foreground">No transactions yet.</div>}
        </div>
      </div>
    </Page>
  );
}
