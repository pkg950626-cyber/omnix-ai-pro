import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Permanently deletes the caller's own account and files. Owners must be removed by another owner. */
export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isOwner } = await context.supabase.rpc("is_owner", { _user_id: context.userId });
    if (isOwner) throw new Error("Owner accounts can't be self-deleted.");
    const { getAdmin } = await import("@/server/account.server");
    const admin = await getAdmin();
    const uid = context.userId;
    for (const folder of ["generations", "uploads", "avatar"]) {
      const { data: items } = await admin.storage.from("media").list(`${uid}/${folder}`, { limit: 1000 });
      if (folder === "generations") {
        for (const dir of items ?? []) {
          const { data: files } = await admin.storage.from("media").list(`${uid}/generations/${dir.name}`);
          if (files?.length) await admin.storage.from("media").remove(files.map((f) => `${uid}/generations/${dir.name}/${f.name}`));
        }
      } else if (items?.length) {
        await admin.storage.from("media").remove(items.map((f) => `${uid}/${folder}/${f.name}`));
      }
    }
    await Promise.all([
      admin.from("generations").delete().eq("user_id", uid),
      admin.from("conversations").delete().eq("user_id", uid),
      admin.from("credit_transactions").delete().eq("user_id", uid),
      admin.from("user_activity").delete().eq("user_id", uid),
    ]);
    const { error } = await admin.auth.admin.deleteUser(uid);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Records last-seen time for the signed-in user (used for activity analytics). */
export const touchLastSeen = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await context.supabase.from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("id", context.userId);
    return { ok: true };
  });
