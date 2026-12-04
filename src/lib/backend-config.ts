// Resolves the public backend URL and publishable key on any host.
// Lovable hosting injects SUPABASE_* at runtime; other hosts (e.g. Cloudflare Pages)
// only provide VITE_* at build time, which Vite inlines into the bundle.
export function publicBackendConfig(): { url: string; key: string } {
  const env = typeof process !== "undefined" ? process.env : ({} as Record<string, string | undefined>);
  const url = env["SUPABASE_URL"] || import.meta.env["VITE_SUPABASE_URL"];
  const key = env["SUPABASE_PUBLISHABLE_KEY"] || import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) {
    const missing = [!url && "VITE_SUPABASE_URL", !key && "VITE_SUPABASE_PUBLISHABLE_KEY"].filter(Boolean).join(", ");
    const msg = `Backend configuration missing: ${missing}. Set these as plain build variables before building.`;
    console.error(`[OMNIX] ${msg}`);
    throw new Error(msg);
  }
  return { url, key };
}
