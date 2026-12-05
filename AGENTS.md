<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Architecture rules (OMNIX AI)

- Signed-in pages live under `src/routes/_authenticated/` (client-only gate + `AppShell` sidebar); public pages are top-level routes. Why: session lives in browser storage.
- All AI calls go through `@lovable.dev/ai-gateway` inside `createServerFn` handlers (or `src/routes/api/*` for streaming); never in browser code. Why: keys stay server-side.
- Every paid action loads the caller via `loadAccount()` from `src/server/account.server.ts` (dynamic import inside the handler), then `assertUsageAllowed` → `charge` → work → `refund` on failure. Why: owner exemption, plan caps, rate limits and idempotent credits are enforced in one place.
- Owner status comes only from the `user_roles` table (`is_owner` RPC through the caller's RLS client), held by the two existing owner rows; signup never grants it (signup auto-confirms). Never derive it from profile fields or the browser.
- Credits change only through the `apply_credit_change` SQL function (service role only, idempotent on `(ref_id, kind)`). Users cannot write `credits`, `plan_id` or `status` (column grants).
- Pure pricing/duration rules live in `src/lib/billing.ts` and are unit-tested in `src/test/billing.test.ts`.
- Generated files go in the private `media` bucket at `<userId>/...`; the UI shows them with signed URLs. Public buckets are blocked in this workspace.
- Long videos are produced as sequential provider clips (one generation row, ordered `output_paths`), started and advanced by the `pollGeneration` server function so jobs survive refreshes.
- Styling uses tokens/utilities from `src/styles.css` (`glass`, `text-signal`, `bg-primary-gradient`, `shadow-glow`, button variants `hero`/`glass`); no raw color classes in components.
- Owner panel actions live in `src/lib/admin.functions.ts`; each handler calls `ownerAdmin()` (is_owner via caller RLS) before using the service client and writes an `admin_logs` row. Why: owner checks must never be frontend-only.
