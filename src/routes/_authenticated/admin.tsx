import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Users, Activity, Image as ImageIcon, Clapperboard, Film, CalendarDays, Coins, AlertTriangle, ShieldCheck, Search, RefreshCw, CheckCircle2, XCircle } from "lucide-react";
import { Page, PageHeader } from "@/components/omnix/app-shell";
import { useAccount } from "@/lib/auth";
import {
  adminOverview, adminListUsers, adminUserDetail, adminAdjustCredits, adminGrantAll, adminSetUserStatus, adminSetUserPlan,
  adminCreditData, adminUpdateCost, adminUpdatePlanLimits, adminAiData, adminToggleModel, adminTestModel, adminGetSettings, adminUpdateSettings,
} from "@/lib/admin.functions";
import { formatCredits, formatDate } from "@/lib/format";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Owner Panel — OMNIX AI" },
      { name: "description", content: "Owner-only control center for OMNIX AI users, credits, AI models and settings." },
      { property: "og:title", content: "Owner Panel — OMNIX AI" },
      { property: "og:description", content: "Manage OMNIX AI users, credits and AI models." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

function AdminPage() {
  const { data: account, isLoading } = useAccount();
  if (isLoading) return <Page><div className="text-sm text-muted-foreground">Loading…</div></Page>;
  if (!account?.isOwner) {
    return (
      <Page>
        <div className="glass mx-auto max-w-md rounded-2xl p-8 text-center">
          <ShieldCheck className="mx-auto size-10 text-muted-foreground" />
          <h1 className="mt-4 text-xl font-semibold">Owner access only</h1>
          <p className="mt-2 text-sm text-muted-foreground">This area is restricted to verified OMNIX AI owners.</p>
          <Button asChild variant="glass" className="mt-6"><Link to="/dashboard">Back to dashboard</Link></Button>
        </div>
      </Page>
    );
  }
  return (
    <Page>
      <PageHeader eyebrow="Owner Panel" title="OMNIX Control Center" description="Live platform data. Every change here is verified on the server and recorded in the audit log." />
      <Tabs defaultValue="overview" className="space-y-6">
        <TabsList className="glass flex h-auto flex-wrap justify-start gap-1 p-1">
          {["overview", "users", "credits", "ai", "settings"].map((t) => (
            <TabsTrigger key={t} value={t} className="capitalize">{t === "ai" ? "AI management" : t}</TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview"><Overview /></TabsContent>
        <TabsContent value="users"><UsersTab /></TabsContent>
        <TabsContent value="credits"><CreditsTab /></TabsContent>
        <TabsContent value="ai"><AiTab /></TabsContent>
        <TabsContent value="settings"><SettingsTab /></TabsContent>
      </Tabs>
    </Page>
  );
}

function Stat({ icon: Icon, label, value, tone }: { icon: typeof Users; label: string; value: string | number; tone?: string }) {
  return (
    <div className="glass rounded-2xl p-5 transition-transform hover:-translate-y-0.5">
      <div className="flex items-center gap-2 text-xs text-muted-foreground"><Icon className={cn("size-4 text-cyan", tone)} />{label}</div>
      <div className="mt-2 text-2xl font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function Overview() {
  const fn = useServerFn(adminOverview);
  const { data, error, refetch, isFetching } = useQuery({ queryKey: ["admin", "overview"], queryFn: () => fn(), refetchInterval: 30_000 });
  if (error) return <p className="text-sm text-destructive">{errMsg(error)}</p>;
  if (!data) return <p className="text-sm text-muted-foreground">Loading live statistics…</p>;
  return (
    <div className="space-y-6">
      <div className="flex justify-end"><Button size="sm" variant="glass" onClick={() => refetch()} disabled={isFetching}><RefreshCw className={cn("size-4", isFetching && "animate-spin")} /> Refresh</Button></div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat icon={Users} label="Registered users" value={data.users} />
        <Stat icon={Activity} label="Active (7 days)" value={data.active} />
        <Stat icon={CalendarDays} label="Generations today" value={data.today} />
        <Stat icon={CalendarDays} label="Generations this month" value={data.thisMonth} />
        <Stat icon={ImageIcon} label="Images generated" value={data.images} />
        <Stat icon={Clapperboard} label="Videos generated" value={data.videos} />
        <Stat icon={Film} label="GIFs generated" value={data.gifs} />
        <Stat icon={AlertTriangle} label="Failed today" value={data.failedToday} tone="text-destructive" />
        <Stat icon={Coins} label="Credits spent (month)" value={formatCredits(data.spentMonth)} />
        <Stat icon={Coins} label="Credits granted (month)" value={formatCredits(data.granted)} />
        <Stat icon={Activity} label="Chat messages" value={data.chats} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="glass rounded-2xl p-5">
          <div className="mb-4 text-sm font-medium">Generations, last 14 days</div>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={data.days}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} stroke="var(--muted-foreground)" fontSize={11} />
                <YAxis allowDecimals={false} stroke="var(--muted-foreground)" fontSize={11} />
                <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 12 }} />
                <Bar dataKey="image" stackId="a" fill="var(--primary)" name="Images" />
                <Bar dataKey="video" stackId="a" fill="var(--accent)" name="Videos" />
                <Bar dataKey="gif" stackId="a" fill="var(--chart-3, var(--ring))" name="GIFs" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="glass rounded-2xl p-5">
          <div className="mb-4 text-sm font-medium">Credits spent, last 14 days</div>
          <div className="h-64">
            <ResponsiveContainer>
              <AreaChart data={data.days}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} stroke="var(--muted-foreground)" fontSize={11} />
                <YAxis allowDecimals={false} stroke="var(--muted-foreground)" fontSize={11} />
                <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 12 }} />
                <Area dataKey="spent" stroke="var(--primary)" fill="var(--primary)" fillOpacity={0.25} name="Credits" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      <div className="glass rounded-2xl p-5">
        <div className="mb-3 text-sm font-medium">AI provider status (from the last check)</div>
        <div className="grid gap-2 md:grid-cols-2">
          {data.models.map((m) => (
            <div key={m.id} className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2 text-sm">
              <span>{m.display_name} <span className="text-xs text-muted-foreground">· {m.kind}</span></span>
              <ModelStatus ok={m.last_test_ok} enabled={m.is_enabled} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ModelStatus({ ok, enabled }: { ok: boolean | null; enabled: boolean }) {
  if (!enabled) return <Badge variant="outline">Disabled</Badge>;
  if (ok === null) return <Badge variant="outline">Not checked</Badge>;
  return ok ? <Badge className="gap-1"><CheckCircle2 className="size-3" />Online</Badge> : <Badge variant="destructive" className="gap-1"><XCircle className="size-3" />Issue</Badge>;
}

type UserRow = Awaited<ReturnType<typeof adminListUsers>>[number];

function UsersTab() {
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<UserRow | null>(null);
  const fn = useServerFn(adminListUsers);
  const { data, error } = useQuery({ queryKey: ["admin", "users", q], queryFn: () => fn({ data: { search: q } }) });
  return (
    <div className="space-y-4">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setQ(search.trim()); }}>
        <Input placeholder="Search by email, username or name" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-md" />
        <Button type="submit" variant="glass"><Search className="size-4" /> Search</Button>
      </form>
      {error && <p className="text-sm text-destructive">{errMsg(error)}</p>}
      <div className="glass overflow-x-auto rounded-2xl">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground"><tr className="border-b border-border/60">
            <th className="p-3">User</th><th className="p-3">Plan</th><th className="p-3 text-right">Credits</th><th className="p-3">Status</th><th className="p-3">Joined</th><th className="p-3" />
          </tr></thead>
          <tbody>
            {(data ?? []).map((u) => (
              <tr key={u.id} className="border-b border-border/40 last:border-0 hover:bg-accent/10">
                <td className="p-3"><div className="font-medium">{u.display_name ?? u.username}{u.isOwner && <Badge className="ml-2">Owner</Badge>}</div><div className="text-xs text-muted-foreground">{u.email}</div></td>
                <td className="p-3 capitalize">{u.plan_id}</td>
                <td className="p-3 text-right tabular-nums">{u.isOwner ? "Unlimited" : formatCredits(u.credits)}</td>
                <td className="p-3"><Badge variant={u.status === "active" ? "outline" : "destructive"} className="capitalize">{u.status}</Badge></td>
                <td className="p-3 text-xs text-muted-foreground">{formatDate(u.created_at)}</td>
                <td className="p-3 text-right"><Button size="sm" variant="glass" onClick={() => setSelected(u)}>Manage</Button></td>
              </tr>
            ))}
            {data && data.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">No users found.</td></tr>}
          </tbody>
        </table>
      </div>
      <UserDialog user={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

function UserDialog({ user, onClose }: { user: UserRow | null; onClose: () => void }) {
  const qc = useQueryClient();
  const detailFn = useServerFn(adminUserDetail);
  const adjust = useServerFn(adminAdjustCredits);
  const setStatus = useServerFn(adminSetUserStatus);
  const setPlan = useServerFn(adminSetUserPlan);
  const [amount, setAmount] = useState("100");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const { data } = useQuery({ queryKey: ["admin", "user", user?.id], enabled: !!user, queryFn: () => detailFn({ data: { userId: user!.id } }) });
  const run = async (f: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await f(); toast.success(ok); await qc.invalidateQueries({ queryKey: ["admin"] }); onClose(); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={!!user} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>{user?.display_name ?? user?.username} <span className="text-sm font-normal text-muted-foreground">{user?.email}</span></DialogTitle></DialogHeader>
        {user && (
          <div className="space-y-5 text-sm">
            <div className="grid grid-cols-3 gap-3">
              <div className="glass rounded-xl p-3"><div className="text-xs text-muted-foreground">Credits</div><div className="text-lg font-semibold">{user.isOwner ? "Unlimited" : formatCredits(user.credits)}</div></div>
              <div className="glass rounded-xl p-3"><div className="text-xs text-muted-foreground">Status</div><div className="text-lg font-semibold capitalize">{user.status}</div></div>
              <div className="glass rounded-xl p-3"><div className="text-xs text-muted-foreground">Last seen</div><div className="text-sm font-medium">{user.last_seen_at ? formatDate(user.last_seen_at) : "Never"}</div></div>
            </div>
            <div className="space-y-2">
              <Label>Add or remove credits (use a minus sign to remove)</Label>
              <div className="flex flex-wrap gap-2">
                <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-32" />
                <Input placeholder="Reason (shown in their history)" value={reason} onChange={(e) => setReason(e.target.value)} className="flex-1" />
                <Button variant="hero" disabled={busy} onClick={() => run(() => adjust({ data: { userId: user.id, amount: Number(amount), reason } }), "Credits updated")}>Apply</Button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Label className="mr-2">Plan</Label>
              {["free", "starter", "pro", "ultra"].map((p) => (
                <Button key={p} size="sm" variant={user.plan_id === p ? "hero" : "glass"} disabled={busy} className="capitalize" onClick={() => run(() => setPlan({ data: { userId: user.id, planId: p } }), "Plan updated")}>{p}</Button>
              ))}
            </div>
            {!user.isOwner && (
              <div className="flex flex-wrap gap-2">
                {user.status !== "active" && <Button size="sm" variant="glass" disabled={busy} onClick={() => run(() => setStatus({ data: { userId: user.id, status: "active" } }), "Account reactivated")}>Reactivate</Button>}
                {user.status !== "suspended" && <Button size="sm" variant="destructive" disabled={busy} onClick={() => run(() => setStatus({ data: { userId: user.id, status: "suspended" } }), "Account suspended")}>Suspend</Button>}
              </div>
            )}
            <div>
              <div className="mb-2 font-medium">Recent generations</div>
              <div className="max-h-48 space-y-1 overflow-y-auto">
                {(data?.generations ?? []).map((g) => (
                  <div key={g.id} className="flex justify-between gap-2 rounded-lg border border-border/40 px-3 py-1.5 text-xs">
                    <span className="truncate"><span className="capitalize">{g.kind}</span> · {g.prompt || "—"}</span>
                    <span className={cn("shrink-0", g.status === "failed" && "text-destructive")}>{g.status} · {formatDate(g.created_at)}</span>
                  </div>
                ))}
                {data && data.generations.length === 0 && <p className="text-xs text-muted-foreground">No generations yet.</p>}
              </div>
            </div>
            <div>
              <div className="mb-2 font-medium">Credit history</div>
              <TxList rows={data?.transactions ?? []} />
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function TxList({ rows }: { rows: { id: string; amount: number; kind: string; description: string; created_at: string; who?: string }[] }) {
  return (
    <div className="max-h-72 space-y-1 overflow-y-auto">
      {rows.map((t) => (
        <div key={t.id} className="flex items-center justify-between gap-2 rounded-lg border border-border/40 px-3 py-1.5 text-xs">
          <span className="truncate">{t.who && <span className="text-muted-foreground">{t.who} · </span>}<span className="capitalize">{t.kind}</span> · {t.description}</span>
          <span className="flex shrink-0 gap-3"><span className={cn("tabular-nums font-medium", t.amount < 0 ? "text-destructive" : "text-signal")}>{t.amount > 0 ? "+" : ""}{t.amount}</span><span className="text-muted-foreground">{formatDate(t.created_at)}</span></span>
        </div>
      ))}
      {rows.length === 0 && <p className="text-xs text-muted-foreground">No transactions yet.</p>}
    </div>
  );
}

function CreditsTab() {
  const qc = useQueryClient();
  const fn = useServerFn(adminCreditData);
  const updateCost = useServerFn(adminUpdateCost);
  const updateLimits = useServerFn(adminUpdatePlanLimits);
  const grantAll = useServerFn(adminGrantAll);
  const { data, error } = useQuery({ queryKey: ["admin", "credits"], queryFn: () => fn() });
  const [amount, setAmount] = useState("50");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  if (error) return <p className="text-sm text-destructive">{errMsg(error)}</p>;
  if (!data) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin"] });
  return (
    <div className="space-y-6">
      <div className="glass rounded-2xl p-5">
        <div className="mb-1 font-medium">Give credits to all active users</div>
        <p className="mb-3 text-xs text-muted-foreground">Each user receives a "reward" entry in their credit history.</p>
        <div className="flex flex-wrap gap-2">
          <Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} className="w-32" />
          <Input placeholder="Reason, e.g. Launch week bonus" value={reason} onChange={(e) => setReason(e.target.value)} className="flex-1" />
          <Button variant="hero" disabled={busy} onClick={async () => {
            if (!confirm(`Give ${amount} credits to every active user?`)) return;
            setBusy(true);
            try { const r = await grantAll({ data: { amount: Number(amount), reason } }); toast.success(`Granted to ${r.users} users`); refresh(); }
            catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
          }}>Grant to all</Button>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="glass rounded-2xl p-5">
          <div className="mb-3 font-medium">Generation costs (credits)</div>
          <div className="space-y-2">
            {data.costs.map((c) => <CostRow key={c.key} label={c.label} value={c.credits} onSave={async (v) => {
              try { await updateCost({ data: { key: c.key, credits: v } }); toast.success(`${c.label} updated`); refresh(); qc.invalidateQueries({ queryKey: ["costs"] }); }
              catch (e) { toast.error(errMsg(e)); }
            }} />)}
          </div>
        </div>
        <div className="glass rounded-2xl p-5">
          <div className="mb-3 font-medium">Daily limits per plan</div>
          <div className="space-y-4">
            {data.plans.map((p) => <PlanLimits key={p.id} plan={p} onSave={async (l) => {
              try { await updateLimits({ data: { id: p.id, ...l } }); toast.success(`${p.name} limits saved`); refresh(); }
              catch (e) { toast.error(errMsg(e)); }
            }} />)}
          </div>
        </div>
      </div>
      <div className="glass rounded-2xl p-5">
        <div className="mb-3 font-medium">All credit transactions (latest 150)</div>
        <TxList rows={data.transactions} />
      </div>
    </div>
  );
}

function CostRow({ label, value, onSave }: { label: string; value: number; onSave: (v: number) => Promise<void> }) {
  const [v, setV] = useState(String(value));
  useEffect(() => setV(String(value)), [value]);
  return (
    <div className="flex items-center gap-2">
      <span className="flex-1 text-sm">{label}</span>
      <Input type="number" min={0} value={v} onChange={(e) => setV(e.target.value)} className="w-24" />
      <Button size="sm" variant="glass" disabled={Number(v) === value} onClick={() => onSave(Number(v))}>Save</Button>
    </div>
  );
}

type Limits = { daily_image_limit: number; daily_video_limit: number; daily_gif_limit: number; daily_chat_limit: number };
function PlanLimits({ plan, onSave }: { plan: Limits & { name: string }; onSave: (l: Limits) => Promise<void> }) {
  const [l, setL] = useState<Limits>({ daily_image_limit: plan.daily_image_limit, daily_video_limit: plan.daily_video_limit, daily_gif_limit: plan.daily_gif_limit, daily_chat_limit: plan.daily_chat_limit });
  const f = (k: keyof Limits, label: string) => (
    <label className="text-xs text-muted-foreground">{label}<Input type="number" min={0} value={l[k]} onChange={(e) => setL({ ...l, [k]: Number(e.target.value) })} className="mt-1" /></label>
  );
  return (
    <div className="rounded-xl border border-border/50 p-3">
      <div className="mb-2 flex items-center justify-between"><span className="text-sm font-medium">{plan.name}</span><Button size="sm" variant="glass" onClick={() => onSave(l)}>Save</Button></div>
      <div className="grid grid-cols-4 gap-2">{f("daily_image_limit", "Images")}{f("daily_video_limit", "Videos")}{f("daily_gif_limit", "GIFs")}{f("daily_chat_limit", "Chats")}</div>
    </div>
  );
}

function AiTab() {
  const qc = useQueryClient();
  const fn = useServerFn(adminAiData);
  const toggle = useServerFn(adminToggleModel);
  const test = useServerFn(adminTestModel);
  const [testing, setTesting] = useState<string | null>(null);
  const { data, error } = useQuery({ queryKey: ["admin", "ai"], queryFn: () => fn() });
  if (error) return <p className="text-sm text-destructive">{errMsg(error)}</p>;
  if (!data) return <p className="text-sm text-muted-foreground">Loading…</p>;
  return (
    <div className="space-y-6">
      <div className="glass rounded-2xl p-5">
        <div className="mb-3 font-medium">Connected AI models</div>
        <div className="space-y-2">
          {data.models.map((m) => (
            <div key={m.id} className="flex flex-col gap-2 rounded-xl border border-border/50 p-3 md:flex-row md:items-center">
              <div className="flex-1">
                <div className="text-sm font-medium">{m.display_name} <span className="text-xs text-muted-foreground">· {m.kind} · {m.provider}</span></div>
                <div className="text-xs text-muted-foreground">{m.id}{m.last_test_at && ` · checked ${formatDate(m.last_test_at)}`}</div>
                {m.last_test_error && <div className={cn("mt-1 text-xs", m.last_test_ok ? "text-muted-foreground" : "text-destructive")}>{m.last_test_error}</div>}
              </div>
              <ModelStatus ok={m.last_test_ok} enabled={m.is_enabled} />
              {m.kind === "chat" && <Button size="sm" variant="glass" disabled={testing === m.id} onClick={async () => {
                setTesting(m.id);
                try { const r = await test({ data: { id: m.id } }); r.ok ? toast.success("Model responded") : toast.error(r.error ?? "Check failed"); qc.invalidateQueries({ queryKey: ["admin"] }); }
                catch (e) { toast.error(errMsg(e)); } finally { setTesting(null); }
              }}>{testing === m.id ? "Checking…" : "Check"}</Button>}
              <Switch checked={m.is_enabled} onCheckedChange={async (v) => {
                try { await toggle({ data: { id: m.id, enabled: v } }); qc.invalidateQueries({ queryKey: ["admin"] }); }
                catch (e) { toast.error(errMsg(e)); }
              }} />
            </div>
          ))}
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="glass rounded-2xl p-5">
          <div className="mb-3 font-medium">Recent failures</div>
          <div className="max-h-96 space-y-1 overflow-y-auto">
            {data.failures.map((g) => (
              <div key={g.id} className="rounded-lg border border-border/40 px-3 py-2 text-xs">
                <div className="flex justify-between"><span className="capitalize">{g.kind} · {g.model_id}</span><span className="text-muted-foreground">{formatDate(g.created_at)}</span></div>
                <div className="mt-1 text-destructive">{g.error ?? "Unknown error"}</div>
              </div>
            ))}
            {data.failures.length === 0 && <p className="text-xs text-muted-foreground">No failed generations.</p>}
          </div>
        </div>
        <div className="glass rounded-2xl p-5">
          <div className="mb-3 font-medium">Latest generations</div>
          <div className="max-h-96 space-y-1 overflow-y-auto">
            {data.recent.map((g) => (
              <div key={g.id} className="flex justify-between gap-2 rounded-lg border border-border/40 px-3 py-1.5 text-xs">
                <span className="truncate"><span className="capitalize">{g.kind}</span> · {g.prompt || "—"}</span>
                <span className={cn("shrink-0", g.status === "failed" && "text-destructive")}>{g.status} · {g.credits_charged} cr</span>
              </div>
            ))}
            {data.recent.length === 0 && <p className="text-xs text-muted-foreground">No generations yet.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

const TOOL_KEYS = ["chat", "image", "video", "gif", "writer", "story", "code", "translate", "summarize", "prompt", "enhance", "voice"];

function SettingsTab() {
  const qc = useQueryClient();
  const fn = useServerFn(adminGetSettings);
  const save = useServerFn(adminUpdateSettings);
  const { data, error } = useQuery({ queryKey: ["admin", "settings"], queryFn: () => fn() });
  const [form, setForm] = useState<Parameters<typeof save>[0]["data"] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!data) return;
    const s = data.settings;
    setForm({
      site_name: s.site_name, tagline: s.tagline, banner_text: s.banner_text, banner_enabled: s.banner_enabled, support_email: s.support_email,
      starting_credits: s.starting_credits, maintenance_mode: s.maintenance_mode, maintenance_message: s.maintenance_message,
      rate_limit_per_minute: s.rate_limit_per_minute, tools_enabled: (s.tools_enabled ?? {}) as Record<string, boolean>,
    });
  }, [data]);
  if (error) return <p className="text-sm text-destructive">{errMsg(error)}</p>;
  if (!data || !form) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm({ ...form, [k]: v });
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="glass space-y-4 rounded-2xl p-5">
        <div className="font-medium">Branding and credits</div>
        <label className="block text-xs text-muted-foreground">Website name<Input className="mt-1" value={form.site_name} onChange={(e) => set("site_name", e.target.value)} /></label>
        <label className="block text-xs text-muted-foreground">Tagline<Input className="mt-1" value={form.tagline} onChange={(e) => set("tagline", e.target.value)} /></label>
        <label className="block text-xs text-muted-foreground">Support email<Input className="mt-1" value={form.support_email} onChange={(e) => set("support_email", e.target.value)} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs text-muted-foreground">Welcome credits for new users<Input type="number" min={0} className="mt-1" value={form.starting_credits} onChange={(e) => set("starting_credits", Number(e.target.value))} /></label>
          <label className="block text-xs text-muted-foreground">Max paid actions per minute<Input type="number" min={1} className="mt-1" value={form.rate_limit_per_minute} onChange={(e) => set("rate_limit_per_minute", Number(e.target.value))} /></label>
        </div>
        <div className="flex items-center justify-between"><Label>Announcement banner</Label><Switch checked={form.banner_enabled} onCheckedChange={(v) => set("banner_enabled", v)} /></div>
        <Textarea placeholder="Banner text" value={form.banner_text} onChange={(e) => set("banner_text", e.target.value)} />
        <div className="flex items-center justify-between"><Label>Maintenance mode (owners can still use the site)</Label><Switch checked={form.maintenance_mode} onCheckedChange={(v) => set("maintenance_mode", v)} /></div>
        <Textarea value={form.maintenance_message} onChange={(e) => set("maintenance_message", e.target.value)} />
      </div>
      <div className="space-y-6">
        <div className="glass rounded-2xl p-5">
          <div className="mb-3 font-medium">Enabled features</div>
          <div className="grid grid-cols-2 gap-3">
            {TOOL_KEYS.map((k) => (
              <div key={k} className="flex items-center justify-between rounded-lg border border-border/40 px-3 py-2 text-sm capitalize">
                {k}<Switch checked={form.tools_enabled[k] !== false} onCheckedChange={(v) => set("tools_enabled", { ...form.tools_enabled, [k]: v })} />
              </div>
            ))}
          </div>
        </div>
        <Button variant="hero" className="w-full" disabled={busy} onClick={async () => {
          setBusy(true);
          try { await save({ data: form }); toast.success("Settings saved"); qc.invalidateQueries({ queryKey: ["admin"] }); qc.invalidateQueries({ queryKey: ["site-settings"] }); }
          catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
        }}>{busy ? "Saving…" : "Save settings"}</Button>
        <div className="glass rounded-2xl p-5">
          <div className="mb-3 font-medium">Owner audit log</div>
          <div className="max-h-80 space-y-1 overflow-y-auto">
            {data.logs.map((l) => (
              <div key={l.id} className="flex justify-between gap-2 rounded-lg border border-border/40 px-3 py-1.5 text-xs">
                <span className="truncate">{l.action} <span className="text-muted-foreground">{JSON.stringify(l.details).slice(0, 80)}</span></span>
                <span className="shrink-0 text-muted-foreground">{formatDate(l.created_at)}</span>
              </div>
            ))}
            {data.logs.length === 0 && <p className="text-xs text-muted-foreground">No owner actions recorded yet.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
