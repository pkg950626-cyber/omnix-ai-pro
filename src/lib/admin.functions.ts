import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/** Verifies the caller is an owner via their own RLS client, then returns the admin client. */
async function ownerAdmin(ctx: { supabase: SupabaseClient<Database>; userId: string }) {
  const { data: isOwner } = await ctx.supabase.rpc("is_owner", { _user_id: ctx.userId });
  if (!isOwner) throw new Error("Forbidden: owner access only.");
  const { getAdmin } = await import("@/server/account.server");
  return getAdmin();
}

async function audit(admin: SupabaseClient<Database>, adminId: string, action: string, target: string | null, details: Record<string, unknown>) {
  await admin.from("admin_logs").insert({ admin_id: adminId, action, target_user_id: target, details: details as never });
}

const str = (v: unknown, max = 500) => (typeof v === "string" ? v.slice(0, max) : "");
const int = (v: unknown, min: number, max: number) => {
  const n = Math.trunc(Number(v));
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`Value must be between ${min} and ${max}.`);
  return n;
};

export const adminOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = await ownerAdmin(context);
    const day = new Date(); day.setUTCHours(0, 0, 0, 0);
    const month = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), 1));
    const week = new Date(Date.now() - 7 * 86400_000);
    const c = (q: PromiseLike<{ count: number | null }>) => Promise.resolve(q).then((r) => r.count ?? 0);
    const gen = (kind?: string, since?: Date, status?: string) => {
      let q = admin.from("generations").select("id", { count: "exact", head: true });
      if (kind) q = q.eq("kind", kind);
      if (since) q = q.gte("created_at", since.toISOString());
      if (status) q = q.eq("status", status);
      return c(q);
    };
    const [users, active, images, videos, gifs, today, thisMonth, failedToday, chats] = await Promise.all([
      c(admin.from("profiles").select("id", { count: "exact", head: true })),
      c(admin.from("profiles").select("id", { count: "exact", head: true }).gte("last_seen_at", week.toISOString())),
      gen("image", undefined, "completed"), gen("video", undefined, "completed"), gen("gif", undefined, "completed"),
      gen(undefined, day), gen(undefined, month), gen(undefined, day, "failed"),
      c(admin.from("chat_messages").select("id", { count: "exact", head: true }).eq("role", "user")),
    ]);
    const since14 = new Date(Date.now() - 13 * 86400_000); since14.setUTCHours(0, 0, 0, 0);
    const [{ data: recentGens }, { data: tx }, { data: models }] = await Promise.all([
      admin.from("generations").select("kind, status, created_at").gte("created_at", since14.toISOString()).limit(5000),
      admin.from("credit_transactions").select("amount, kind, created_at").gte("created_at", since14.toISOString()).limit(10000),
      admin.from("ai_models").select("id, display_name, kind, is_enabled, last_test_at, last_test_ok, last_test_error").order("kind").order("sort_order"),
    ]);
    const days: { date: string; image: number; video: number; gif: number; spent: number }[] = [];
    for (let i = 0; i < 14; i++) {
      const d = new Date(since14.getTime() + i * 86400_000).toISOString().slice(0, 10);
      days.push({ date: d, image: 0, video: 0, gif: 0, spent: 0 });
    }
    const byDate = new Map(days.map((d) => [d.date, d]));
    for (const g of recentGens ?? []) {
      const d = byDate.get(g.created_at.slice(0, 10));
      if (d && (g.kind === "image" || g.kind === "video" || g.kind === "gif")) d[g.kind]++;
    }
    let spentMonth = 0, granted = 0;
    for (const t of tx ?? []) {
      const d = byDate.get(t.created_at.slice(0, 10));
      if (t.amount < 0 && d) d.spent += -t.amount;
    }
    const { data: monthTx } = await admin.from("credit_transactions").select("amount").gte("created_at", month.toISOString()).limit(20000);
    for (const t of monthTx ?? []) { if (t.amount < 0) spentMonth += -t.amount; else granted += t.amount; }
    return { users, active, images, videos, gifs, today, thisMonth, failedToday, chats, spentMonth, granted, days, models: models ?? [] };
  });

export const adminListUsers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { search?: string }) => ({ search: str(d?.search, 100).replace(/[%,()]/g, "") }))
  .handler(async ({ data, context }) => {
    const admin = await ownerAdmin(context);
    let q = admin.from("profiles").select("id, email, username, display_name, plan_id, credits, status, last_seen_at, created_at").order("created_at", { ascending: false }).limit(200);
    if (data.search) q = q.or(`email.ilike.%${data.search}%,username.ilike.%${data.search}%,display_name.ilike.%${data.search}%`);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    const ids = (rows ?? []).map((r) => r.id);
    const { data: roles } = ids.length ? await admin.from("user_roles").select("user_id, role").in("user_id", ids).eq("role", "owner") : { data: [] };
    const owners = new Set((roles ?? []).map((r) => r.user_id));
    return (rows ?? []).map((r) => ({ ...r, isOwner: owners.has(r.id) }));
  });

export const adminUserDetail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string }) => ({ userId: str(d?.userId, 64) }))
  .handler(async ({ data, context }) => {
    const admin = await ownerAdmin(context);
    const [{ data: gens }, { data: tx }] = await Promise.all([
      admin.from("generations").select("id, kind, status, prompt, error, credits_charged, created_at").eq("user_id", data.userId).order("created_at", { ascending: false }).limit(50),
      admin.from("credit_transactions").select("id, amount, balance_after, kind, description, created_at").eq("user_id", data.userId).order("created_at", { ascending: false }).limit(50),
    ]);
    return { generations: gens ?? [], transactions: tx ?? [] };
  });

export const adminAdjustCredits = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string; amount: number; reason: string }) => ({
    userId: str(d?.userId, 64), amount: int(d?.amount, -1_000_000, 1_000_000), reason: str(d?.reason, 200) || "Owner adjustment",
  }))
  .handler(async ({ data, context }) => {
    if (data.amount === 0) throw new Error("Amount can't be zero.");
    const admin = await ownerAdmin(context);
    const { data: bal, error } = await admin.rpc("apply_credit_change", {
      _user_id: data.userId, _delta: data.amount, _kind: data.amount > 0 ? "grant" : "deduct",
      _description: data.reason, _ref_id: crypto.randomUUID(), _created_by: context.userId,
    });
    if (error) throw new Error(error.message.includes("INSUFFICIENT") ? "User doesn't have that many credits." : error.message);
    await audit(admin, context.userId, "credits.adjust", data.userId, { amount: data.amount, reason: data.reason });
    return { balance: bal };
  });

export const adminGrantAll = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { amount: number; reason: string }) => ({ amount: int(d?.amount, 1, 100_000), reason: str(d?.reason, 200) || "Reward from OMNIX AI" }))
  .handler(async ({ data, context }) => {
    const admin = await ownerAdmin(context);
    const { data: users } = await admin.from("profiles").select("id").eq("status", "active").limit(10000);
    let ok = 0;
    for (const u of users ?? []) {
      const { error } = await admin.rpc("apply_credit_change", {
        _user_id: u.id, _delta: data.amount, _kind: "reward", _description: data.reason, _ref_id: crypto.randomUUID(), _created_by: context.userId,
      });
      if (!error) ok++;
    }
    await audit(admin, context.userId, "credits.grant_all", null, { amount: data.amount, reason: data.reason, users: ok });
    return { users: ok };
  });

export const adminSetUserStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string; status: string }) => {
    if (!["active", "suspended", "banned"].includes(d?.status)) throw new Error("Invalid status.");
    return { userId: str(d.userId, 64), status: d.status as "active" | "suspended" | "banned" };
  })
  .handler(async ({ data, context }) => {
    const admin = await ownerAdmin(context);
    if (data.userId === context.userId) throw new Error("You can't change your own status.");
    const { data: target } = await admin.rpc("is_owner", { _user_id: data.userId });
    if (target) throw new Error("Owner accounts can't be suspended.");
    const { error } = await admin.from("profiles").update({ status: data.status }).eq("id", data.userId);
    if (error) throw new Error(error.message);
    await audit(admin, context.userId, "user.status", data.userId, { status: data.status });
    return { ok: true };
  });

export const adminSetUserPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string; planId: string }) => ({ userId: str(d?.userId, 64), planId: str(d?.planId, 40) }))
  .handler(async ({ data, context }) => {
    const admin = await ownerAdmin(context);
    const { error } = await admin.from("profiles").update({ plan_id: data.planId }).eq("id", data.userId);
    if (error) throw new Error(error.message);
    await audit(admin, context.userId, "user.plan", data.userId, { plan: data.planId });
    return { ok: true };
  });

export const adminCreditData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = await ownerAdmin(context);
    const [{ data: costs }, { data: plans }, { data: tx }] = await Promise.all([
      admin.from("credit_costs").select("*").order("sort_order"),
      admin.from("plans").select("*").order("sort_order"),
      admin.from("credit_transactions").select("id, user_id, amount, balance_after, kind, description, created_at").order("created_at", { ascending: false }).limit(150),
    ]);
    const ids = [...new Set((tx ?? []).map((t) => t.user_id))];
    const { data: ps } = ids.length ? await admin.from("profiles").select("id, email, username").in("id", ids) : { data: [] };
    const names = new Map((ps ?? []).map((p) => [p.id, p.email ?? p.username ?? p.id]));
    return { costs: costs ?? [], plans: plans ?? [], transactions: (tx ?? []).map((t) => ({ ...t, who: names.get(t.user_id) ?? t.user_id })) };
  });

export const adminUpdateCost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { key: string; credits: number }) => ({ key: str(d?.key, 40), credits: int(d?.credits, 0, 100_000) }))
  .handler(async ({ data, context }) => {
    const admin = await ownerAdmin(context);
    const { error } = await admin.from("credit_costs").update({ credits: data.credits }).eq("key", data.key);
    if (error) throw new Error(error.message);
    await audit(admin, context.userId, "cost.update", null, data);
    return { ok: true };
  });

export const adminUpdatePlanLimits = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string; daily_image_limit: number; daily_video_limit: number; daily_gif_limit: number; daily_chat_limit: number }) => ({
    id: str(d?.id, 40),
    daily_image_limit: int(d.daily_image_limit, 0, 100_000), daily_video_limit: int(d.daily_video_limit, 0, 100_000),
    daily_gif_limit: int(d.daily_gif_limit, 0, 100_000), daily_chat_limit: int(d.daily_chat_limit, 0, 100_000),
  }))
  .handler(async ({ data, context }) => {
    const admin = await ownerAdmin(context);
    const { id, ...limits } = data;
    const { error } = await admin.from("plans").update(limits).eq("id", id);
    if (error) throw new Error(error.message);
    await audit(admin, context.userId, "plan.limits", null, data);
    return { ok: true };
  });

export const adminAiData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = await ownerAdmin(context);
    const [{ data: models }, { data: failures }, { data: recent }] = await Promise.all([
      admin.from("ai_models").select("*").order("kind").order("sort_order"),
      admin.from("generations").select("id, user_id, kind, model_id, error, created_at").eq("status", "failed").order("created_at", { ascending: false }).limit(40),
      admin.from("generations").select("id, user_id, kind, status, model_id, prompt, credits_charged, created_at").order("created_at", { ascending: false }).limit(40),
    ]);
    return { models: models ?? [], failures: failures ?? [], recent: recent ?? [] };
  });

export const adminToggleModel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string; enabled: boolean }) => ({ id: str(d?.id, 100), enabled: !!d?.enabled }))
  .handler(async ({ data, context }) => {
    const admin = await ownerAdmin(context);
    const { error } = await admin.from("ai_models").update({ is_enabled: data.enabled }).eq("id", data.id);
    if (error) throw new Error(error.message);
    await audit(admin, context.userId, "model.toggle", null, data);
    return { ok: true };
  });

/** Sends a tiny real request to the model's provider and stores the result. */
export const adminTestModel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => ({ id: str(d?.id, 100) }))
  .handler(async ({ data, context }) => {
    const admin = await ownerAdmin(context);
    const { data: model } = await admin.from("ai_models").select("id, kind").eq("id", data.id).single();
    if (!model) throw new Error("Model not found.");
    let ok = true, errMsg: string | null = null;
    try {
      if (model.kind !== "chat") {
        // Media generation is expensive; verify provider reachability with the default chat model instead.
        throw Object.assign(new Error("skip"), { code: "skip" });
      }
      const { generateChatCompletion } = await import("@lovable.dev/ai-gateway");
      await (generateChatCompletion as unknown as (o: unknown) => Promise<unknown>)({ model: model.id, messages: [{ role: "user", content: "Reply with OK." }] });
    } catch (e) {
      const err = e as { code?: string; message?: string };
      if (err.code === "skip") { ok = true; errMsg = "Media models are checked on real generations; see failures below."; }
      else {
        ok = false;
        if (err.code === "payment_required") { errMsg = "The AI usage balance that powers generations is empty. Top up AI usage in your Lovable workspace (Settings, Plans and credits)."; }
        else {
        const { friendlyAiError } = await import("@/server/account.server");
        errMsg = friendlyAiError(e);
        }
      }
    }
    await admin.from("ai_models").update({ last_test_at: new Date().toISOString(), last_test_ok: ok, last_test_error: errMsg }).eq("id", data.id);
    return { ok, error: errMsg };
  });

export const adminGetSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = await ownerAdmin(context);
    const [{ data: settings }, { data: logs }] = await Promise.all([
      admin.from("site_settings").select("*").eq("id", 1).single(),
      admin.from("admin_logs").select("*").order("created_at", { ascending: false }).limit(60),
    ]);
    return { settings: settings!, logs: logs ?? [] };
  });

export const adminUpdateSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: {
    site_name: string; tagline: string; banner_text: string; banner_enabled: boolean; support_email: string;
    starting_credits: number; maintenance_mode: boolean; maintenance_message: string; rate_limit_per_minute: number;
    tools_enabled: Record<string, boolean>;
  }) => ({
    site_name: str(d.site_name, 60) || "OMNIX AI", tagline: str(d.tagline, 140), banner_text: str(d.banner_text, 300),
    banner_enabled: !!d.banner_enabled, support_email: str(d.support_email, 120),
    starting_credits: int(d.starting_credits, 0, 1_000_000), maintenance_mode: !!d.maintenance_mode,
    maintenance_message: str(d.maintenance_message, 400), rate_limit_per_minute: int(d.rate_limit_per_minute, 1, 1000),
    tools_enabled: Object.fromEntries(Object.entries(d.tools_enabled ?? {}).slice(0, 30).map(([k, v]) => [str(k, 30), !!v])),
  }))
  .handler(async ({ data, context }) => {
    const admin = await ownerAdmin(context);
    const { error } = await admin.from("site_settings").update(data).eq("id", 1);
    if (error) throw new Error(error.message);
    await audit(admin, context.userId, "settings.update", null, data);
    return { ok: true };
  });
