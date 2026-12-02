// Server-only helpers. Import dynamically inside server function handlers.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/integrations/supabase/types";
import { chargeFor } from "@/lib/billing";

type Admin = SupabaseClient<Database>;
type UserClient = SupabaseClient<Database>;

export type ServerAccount = {
  userId: string;
  profile: Tables<"profiles">;
  plan: Tables<"plans">;
  isOwner: boolean;
  settings: Tables<"site_settings">;
};

export async function getAdmin(): Promise<Admin> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/** Loads the caller's account. Owner status is verified through the caller's own RLS client. */
export async function loadAccount(userClient: UserClient, userId: string): Promise<ServerAccount> {
  const admin = await getAdmin();
  const [{ data: isOwner }, { data: profile, error }, { data: settings }] = await Promise.all([
    userClient.rpc("is_owner", { _user_id: userId }),
    admin.from("profiles").select("*").eq("id", userId).single(),
    admin.from("site_settings").select("*").eq("id", 1).single(),
  ]);
  if (error || !profile) throw new Error("Account not found.");
  const { data: plan } = await admin.from("plans").select("*").eq("id", profile.plan_id).single();
  if (!plan || !settings) throw new Error("Account configuration missing.");
  const acct: ServerAccount = { userId, profile, plan, isOwner: !!isOwner, settings };
  if (!acct.isOwner) {
    if (profile.status === "banned") throw new Error("This account has been banned.");
    if (profile.status === "suspended") throw new Error("This account is suspended. Contact support.");
    if (settings.maintenance_mode) throw new Error(settings.maintenance_message);
  }
  return acct;
}

export async function getCosts(): Promise<Record<string, number>> {
  const admin = await getAdmin();
  const { data } = await admin.from("credit_costs").select("key, credits");
  return Object.fromEntries((data ?? []).map((r) => [r.key, r.credits]));
}

export function toolEnabled(acct: ServerAccount, tool: string) {
  if (acct.isOwner) return;
  const tools = (acct.settings.tools_enabled ?? {}) as Record<string, boolean>;
  if (tools[tool] === false) throw new Error("This tool is currently disabled.");
}

/** Per-minute rate limit and daily plan quota for ordinary users. Owners skip both. */
export async function assertUsageAllowed(acct: ServerAccount, kind: "image" | "video" | "gif" | "voice" | "chat") {
  if (acct.isOwner) return;
  const admin = await getAdmin();
  const minuteAgo = new Date(Date.now() - 60_000).toISOString();
  const { count: recent } = await admin
    .from("credit_transactions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", acct.userId)
    .eq("kind", "spend")
    .gte("created_at", minuteAgo);
  if ((recent ?? 0) >= acct.settings.rate_limit_per_minute) {
    throw new Error("You're going a little fast. Please wait a minute and try again.");
  }
  if (kind === "chat") return;
  const limit =
    kind === "image" ? acct.plan.daily_image_limit : kind === "video" ? acct.plan.daily_video_limit : kind === "gif" ? acct.plan.daily_gif_limit : acct.plan.daily_image_limit;
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const { count } = await admin
    .from("generations")
    .select("id", { count: "exact", head: true })
    .eq("user_id", acct.userId)
    .eq("kind", kind)
    .neq("status", "failed")
    .gte("created_at", dayStart.toISOString());
  if ((count ?? 0) >= limit) {
    throw new Error(`Daily ${kind} limit reached for the ${acct.plan.name} plan (${limit}/day).`);
  }
}

/** Charges credits once per ref id. Owners are never charged. Returns amount charged. */
export async function charge(acct: ServerAccount, cost: number, description: string, refId: string | null) {
  const amount = chargeFor(acct.isOwner, cost);
  if (amount === 0) return 0;
  const admin = await getAdmin();
  const { error } = await admin.rpc("apply_credit_change", {
    _user_id: acct.userId,
    _delta: -amount,
    _kind: "spend",
    _description: description,
    ...(refId ? { _ref_id: refId } : {}),
  });
  if (error) {
    if (error.message.includes("INSUFFICIENT_CREDITS")) {
      throw new Error(`Not enough credits. This needs ${amount} credits and you have ${acct.profile.credits}.`);
    }
    throw new Error(error.message);
  }
  return amount;
}

/** Refunds a previous charge exactly once (idempotent on ref id). */
export async function refund(userId: string, amount: number, description: string, refId: string) {
  if (amount <= 0) return;
  const admin = await getAdmin();
  await admin.rpc("apply_credit_change", {
    _user_id: userId,
    _delta: amount,
    _kind: "refund",
    _description: description,
    _ref_id: refId,
  });
}

export async function logActivity(userId: string, action: string, details: Record<string, unknown> = {}) {
  const admin = await getAdmin();
  await admin.from("user_activity").insert({ user_id: userId, action, details: details as never });
}

export function friendlyAiError(e: unknown): string {
  const err = e as { name?: string; code?: string; message?: string; retryAfter?: number };
  switch (err?.code) {
    case "rate_limited":
      return "The AI service is busy right now. Please try again in a moment.";
    case "payment_required":
      return "OMNIX AI's generation service is temporarily unavailable. Your credits were not charged. Please try again later.";
    case "permission_denied":
      return "This AI model isn't available for this workspace right now.";
    case "request_rejected":
      return "The AI provider rejected this request. Try a different prompt or settings.";
    case "timeout":
    case "network_error":
      return "The AI service didn't respond in time. Please try again.";
    default:
      return err?.message || "Something went wrong with the AI request.";
  }
}
