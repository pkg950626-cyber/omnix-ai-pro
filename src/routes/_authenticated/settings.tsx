import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, LogOut, Trash2, KeyRound } from "lucide-react";
import { Page, PageHeader } from "@/components/omnix/app-shell";
import { supabase } from "@/integrations/supabase/client";
import { useAccount, signOut } from "@/lib/auth";
import { deleteMyAccount } from "@/lib/account.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Account Settings — OMNIX AI" },
      { name: "description", content: "Manage your OMNIX AI password, session and account." },
      { property: "og:title", content: "Account Settings — OMNIX AI" },
      { property: "og:description", content: "Security and account settings." },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { data: account } = useAccount();
  const navigate = useNavigate();
  const del = useServerFn(deleteMyAccount);
  const [current, setCurrent] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const email = account?.profile.email ?? "";

  return (
    <Page className="max-w-3xl">
      <PageHeader eyebrow="Settings" title="Account settings" />
      <section className="glass space-y-4 rounded-2xl p-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><KeyRound className="size-5 text-cyan" /> Password</h2>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (pw.length < 8) { toast.error("New password needs at least 8 characters"); return; }
            setBusy(true);
            const { error } = await supabase.auth.updateUser({ password: pw, current_password: current } as { password: string });
            setBusy(false);
            if (error) { toast.error(error.message); return; }
            setPw(""); setCurrent("");
            toast.success("Password changed");
          }}
        >
          <div className="space-y-1.5"><Label htmlFor="cur">Current password</Label><Input id="cur" type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" /></div>
          <div className="space-y-1.5"><Label htmlFor="new">New password</Label><Input id="new" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></div>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Button type="submit" variant="hero" disabled={busy || !pw}>{busy && <Loader2 className="animate-spin" />} Change password</Button>
            <Button
              type="button"
              variant="ghost"
              disabled={resetSent || !email}
              onClick={async () => {
                const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
                if (error) { toast.error(error.message); return; }
                setResetSent(true);
                toast.success("Reset link sent to your email");
              }}
            >
              {resetSent ? "Reset link sent" : "Signed in with Google? Email me a reset link"}
            </Button>
          </div>
        </form>
      </section>
      <section className="glass flex flex-wrap items-center justify-between gap-4 rounded-2xl p-6">
        <div><h2 className="text-lg font-semibold">Session</h2><p className="text-sm text-muted-foreground">Signed in as {email}</p></div>
        <Button variant="glass" onClick={() => signOut()}><LogOut /> Log out</Button>
      </section>
      {!account?.isOwner && (
        <section className="glass flex flex-wrap items-center justify-between gap-4 rounded-2xl border-destructive/40 p-6">
          <div><h2 className="text-lg font-semibold">Delete account</h2><p className="text-sm text-muted-foreground">Permanently removes your account, chats, creations and credits.</p></div>
          <AlertDialog>
            <AlertDialogTrigger asChild><Button variant="destructive"><Trash2 /> Delete account</Button></AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete your account?</AlertDialogTitle>
                <AlertDialogDescription>This can't be undone. All your chats, images, videos, GIFs and credits will be permanently deleted.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={async () => {
                    try {
                      await del();
                      await supabase.auth.signOut();
                      toast.success("Account deleted");
                      navigate({ to: "/" });
                    } catch (e) {
                      toast.error((e as Error).message);
                    }
                  }}
                >
                  Delete permanently
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </section>
      )}
    </Page>
  );
}
