import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Camera, Loader2, Crown } from "lucide-react";
import { z } from "zod";
import { Page, PageHeader } from "@/components/omnix/app-shell";
import { supabase } from "@/integrations/supabase/client";
import { useAccount, useRefreshAccount } from "@/lib/auth";
import { formatCredits, formatDate } from "@/lib/format";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "Profile — OMNIX AI" },
      { name: "description", content: "Edit your OMNIX AI username, display name, bio and profile picture." },
      { property: "og:title", content: "Profile — OMNIX AI" },
      { property: "og:description", content: "Your OMNIX AI profile." },
    ],
  }),
  component: ProfilePage,
});

const schema = z.object({
  username: z.string().trim().min(3, "Username needs at least 3 characters").max(20).regex(/^[a-zA-Z0-9_]+$/, "Letters, numbers and underscores only"),
  display_name: z.string().trim().min(1, "Enter a display name").max(50),
  bio: z.string().trim().max(300),
});

function ProfilePage() {
  const { data: account } = useAccount();
  const refresh = useRefreshAccount();
  const p = account?.profile;
  const [form, setForm] = useState({ username: "", display_name: "", bio: "" });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (p) setForm({ username: p.username ?? "", display_name: p.display_name ?? "", bio: p.bio ?? "" });
  }, [p]);

  async function save() {
    const parsed = schema.safeParse(form);
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message); return; }
    setSaving(true);
    const { error } = await supabase.from("profiles").update(parsed.data).eq("id", p!.id);
    setSaving(false);
    if (error) { toast.error(error.code === "23505" ? "That username is taken" : error.message); return; }
    toast.success("Profile saved");
    refresh();
  }

  async function uploadAvatar(f: File) {
    if (!f.type.startsWith("image/")) { toast.error("Choose an image file"); return; }
    if (f.size > 5 * 1024 * 1024) { toast.error("Image must be under 5 MB"); return; }
    setUploading(true);
    try {
      const path = `${p!.id}/avatar/${Date.now()}.${f.name.split(".").pop() ?? "png"}`;
      const { error } = await supabase.storage.from("media").upload(path, f, { contentType: f.type });
      if (error) throw error;
      const { data, error: sErr } = await supabase.storage.from("media").createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
      if (sErr) throw sErr;
      const { error: uErr } = await supabase.from("profiles").update({ avatar_url: data.signedUrl }).eq("id", p!.id);
      if (uErr) throw uErr;
      toast.success("Profile picture updated");
      refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploading(false);
    }
  }

  if (!p) return null;
  return (
    <Page>
      <PageHeader eyebrow="Profile" title="Your profile" />
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <div className="glass flex flex-col items-center rounded-2xl p-6 text-center">
          <div className="relative">
            <Avatar className="size-28 ring-2 ring-primary/50">
              {p.avatar_url && <AvatarImage src={p.avatar_url} alt="" />}
              <AvatarFallback className="bg-primary-gradient text-3xl text-primary-foreground">{(p.display_name ?? p.username ?? "U").slice(0, 1).toUpperCase()}</AvatarFallback>
            </Avatar>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) uploadAvatar(f); }} />
            <button onClick={() => fileRef.current?.click()} className="glass-strong absolute bottom-0 right-0 grid size-9 place-items-center rounded-full" aria-label="Change profile picture">
              {uploading ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
            </button>
          </div>
          <div className="mt-4 font-display text-xl font-semibold">{p.display_name}</div>
          <div className="text-sm text-muted-foreground">@{p.username}</div>
          {account?.isOwner && <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-3 py-1 text-xs text-cyan"><Crown className="size-3.5" /> Owner</div>}
          <div className="mt-6 grid w-full grid-cols-2 gap-3 text-left text-sm">
            <div className="rounded-xl bg-muted/60 p-3"><div className="text-xs text-muted-foreground">Plan</div><div className="font-medium">{account?.isOwner ? "Owner" : account?.plan?.name}</div></div>
            <div className="rounded-xl bg-muted/60 p-3"><div className="text-xs text-muted-foreground">Credits</div><div className="font-medium">{account?.isOwner ? "Unlimited" : formatCredits(p.credits)}</div></div>
            <div className="col-span-2 rounded-xl bg-muted/60 p-3"><div className="text-xs text-muted-foreground">Member since</div><div className="font-medium">{formatDate(p.created_at)}</div></div>
          </div>
        </div>
        <div className="glass space-y-5 rounded-2xl p-6">
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="un">Username</Label><Input id="un" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="dn">Display name</Label><Input id="dn" value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} /></div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="em">Email</Label><Input id="em" value={p.email ?? ""} disabled /></div>
          <div className="space-y-1.5"><Label htmlFor="bio">Bio</Label><Textarea id="bio" value={form.bio} maxLength={300} onChange={(e) => setForm({ ...form, bio: e.target.value })} placeholder="A few words about what you create" /></div>
          <div className="flex justify-end"><Button variant="hero" onClick={save} disabled={saving}>{saving && <Loader2 className="animate-spin" />} Save changes</Button></div>
        </div>
      </div>
    </Page>
  );
}
