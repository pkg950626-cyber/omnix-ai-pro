import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { publicBackendConfig } from "@/lib/backend-config";

function publicClient() {
  const { url, key } = publicBackendConfig();
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

/** Public site content: settings, active plans, credit costs, announcements. */
export const getPublicSite = createServerFn({ method: "GET" }).handler(async () => {
  let sb: ReturnType<typeof publicClient>;
  try {
    sb = publicClient();
  } catch {
    return { settings: null, plans: [], costs: [], announcements: [] };
  }
  const [settings, plans, costs, announcements] = await Promise.all([
    sb.from("site_settings").select("site_name, tagline, logo_url, hero_title, hero_subtitle, banner_text, banner_enabled, footer_text, support_email, support_links, maintenance_mode, maintenance_message, tools_enabled, starting_credits").eq("id", 1).single(),
    sb.from("plans").select("*").eq("is_active", true).order("sort_order"),
    sb.from("credit_costs").select("*").order("sort_order"),
    sb.from("announcements").select("*").eq("is_active", true).order("created_at", { ascending: false }).limit(3),
  ]);
  return {
    settings: settings.data,
    plans: plans.data ?? [],
    costs: costs.data ?? [],
    announcements: announcements.data ?? [],
  };
});
