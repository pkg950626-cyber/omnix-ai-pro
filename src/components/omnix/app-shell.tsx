import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard, MessageSquare, Image as ImageIcon, Clapperboard, Film, Wrench, FolderOpen,
  Gem, Coins, History, UserRound, Settings, ShieldCheck, LogOut, Menu, X, Construction,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { touchLastSeen } from "@/lib/account.functions";
import { OmnixLogo } from "./logo";
import { useAccount, signOut } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { formatCredits } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const NAV = [
  { to: "/dashboard", label: "Home", icon: LayoutDashboard },
  { to: "/chat", label: "AI Chat", icon: MessageSquare },
  { to: "/image", label: "Image Generator", icon: ImageIcon },
  { to: "/video", label: "Video Generator", icon: Clapperboard },
  { to: "/gif", label: "GIF Generator", icon: Film },
  { to: "/tools", label: "AI Tools", icon: Wrench },
  { to: "/library", label: "My Library", icon: FolderOpen },
  { to: "/plans", label: "Plans", icon: Gem },
  { to: "/credits", label: "Credits", icon: Coins },
  { to: "/history", label: "History", icon: History },
  { to: "/profile", label: "Profile", icon: UserRound },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

export function useSiteSettings() {
  return useQuery({
    queryKey: ["site-settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("site_settings").select("*").eq("id", 1).single();
      if (error) throw error;
      return data;
    },
    staleTime: 60_000,
  });
}

function NavList({ onNavigate, isOwner }: { onNavigate?: (() => void) | undefined; isOwner: boolean }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const item = (to: string, label: string, Icon: typeof LayoutDashboard, extra?: string) => {
    const active = pathname === to || pathname.startsWith(to + "/");
    return (
      <Link
        key={to}
        to={to}
        onClick={onNavigate}
        className={cn(
          "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
          active && "bg-sidebar-accent text-sidebar-accent-foreground shadow-glow",
          extra,
        )}
      >
        <Icon className={cn("size-4 shrink-0 transition-colors", active ? "text-cyan" : "text-muted-foreground group-hover:text-cyan")} />
        {label}
      </Link>
    );
  };
  return (
    <nav className="flex flex-col gap-0.5">
      {NAV.map((n) => item(n.to, n.label, n.icon))}
      {isOwner && (
        <>
          <div className="mx-3 my-3 h-px bg-sidebar-border" />
          {item("/admin", "Owner Panel", ShieldCheck)}
        </>
      )}
    </nav>
  );
}

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const { data: account } = useAccount();
  const { data: settings } = useSiteSettings();
  const p = account?.profile;
  return (
    <div className="flex h-full flex-col gap-5 p-4">
      <Link to="/dashboard" onClick={onNavigate} className="px-2 pt-1">
        <OmnixLogo name={settings?.site_name ?? "OMNIX AI"} />
      </Link>
      <Link to="/credits" onClick={onNavigate} className="glass rounded-xl px-4 py-3 transition hover:shadow-glow">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{account?.isOwner ? "Owner" : account?.plan?.name ?? "Plan"}</span>
          <Coins className="size-3.5 text-cyan" />
        </div>
        <div className="mt-1 font-display text-xl font-semibold">
          {account?.isOwner ? <span className="text-signal">Unlimited</span> : formatCredits(p?.credits)}
          {!account?.isOwner && <span className="ml-1 text-xs font-normal text-muted-foreground">credits</span>}
        </div>
      </Link>
      <div className="-mx-1 flex-1 overflow-y-auto px-1">
        <NavList onNavigate={onNavigate} isOwner={!!account?.isOwner} />
      </div>
      <div className="flex items-center gap-3 rounded-xl border border-sidebar-border px-3 py-2.5">
        <Avatar className="size-8">
          {p?.avatar_url && <AvatarImage src={p.avatar_url} alt="" />}
          <AvatarFallback className="bg-primary-gradient text-xs text-primary-foreground">
            {(p?.display_name ?? p?.username ?? "U").slice(0, 1).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{p?.display_name ?? p?.username}</div>
          <div className="truncate text-xs text-muted-foreground">@{p?.username}</div>
        </div>
        <button
          onClick={() => signOut()}
          className="rounded-md p-1.5 text-muted-foreground transition hover:bg-sidebar-accent hover:text-foreground"
          aria-label="Log out"
        >
          <LogOut className="size-4" />
        </button>
      </div>
    </div>
  );
}

function Maintenance({ message }: { message: string }) {
  return (
    <div className="flex min-h-[70vh] items-center justify-center p-6">
      <div className="glass max-w-md rounded-2xl p-8 text-center">
        <Construction className="mx-auto size-10 text-cyan" />
        <h1 className="mt-4 text-2xl font-semibold">Maintenance in progress</h1>
        <p className="mt-2 text-sm text-muted-foreground">{message}</p>
      </div>
    </div>
  );
}

function AccountBlocked({ status }: { status: string }) {
  return (
    <div className="flex min-h-[70vh] items-center justify-center p-6">
      <div className="glass max-w-md rounded-2xl p-8 text-center">
        <h1 className="text-2xl font-semibold">Account {status}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your account can't use OMNIX AI right now. Please contact support if you think this is a mistake.
        </p>
        <button onClick={() => signOut()} className="mt-6 text-sm text-primary underline-offset-4 hover:underline">Log out</button>
      </div>
    </div>
  );
}

export function AppShell() {
  const [open, setOpen] = useState(false);
  const touch = useServerFn(touchLastSeen);
  useEffect(() => {
    touch().catch(() => {});
  }, [touch]);
  const { data: account } = useAccount();
  const { data: settings } = useSiteSettings();

  let content: ReactNode = <Outlet />;
  if (account && !account.isOwner) {
    if (account.profile.status !== "active") content = <AccountBlocked status={account.profile.status} />;
    else if (settings?.maintenance_mode) content = <Maintenance message={settings.maintenance_message} />;
  }

  return (
    <div className="relative min-h-screen">
      <div className="omnix-aurora"><div className="omnix-grid" /></div>
      <aside className="glass-strong fixed inset-y-0 left-0 z-30 hidden w-64 border-y-0 border-l-0 lg:block">
        <SidebarBody />
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button className="absolute inset-0 bg-background/70 backdrop-blur-sm" onClick={() => setOpen(false)} aria-label="Close menu" />
          <aside className="glass-strong absolute inset-y-0 left-0 w-72 animate-in slide-in-from-left duration-200">
            <button onClick={() => setOpen(false)} className="absolute right-3 top-4 rounded-md p-1.5 text-muted-foreground hover:text-foreground" aria-label="Close menu">
              <X className="size-5" />
            </button>
            <SidebarBody onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="glass-strong sticky top-0 z-20 flex h-14 items-center gap-3 border-x-0 border-t-0 px-4 lg:hidden">
          <button onClick={() => setOpen(true)} className="rounded-md p-1.5 text-muted-foreground hover:text-foreground" aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <OmnixLogo name={settings?.site_name ?? "OMNIX AI"} />
        </header>
        {settings?.banner_enabled && settings.banner_text && (
          <div className="bg-signal px-4 py-2 text-center text-sm font-medium text-primary-foreground">{settings.banner_text}</div>
        )}
        <main className="min-h-[calc(100vh-3.5rem)] lg:min-h-screen">{content}</main>
      </div>
    </div>
  );
}

/** Standard page wrapper for app pages. */
export function PageHeader({ title, description, actions, eyebrow }: { title: string; description?: string; actions?: ReactNode; eyebrow?: string }) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        {eyebrow && <div className="mb-2 text-xs font-medium uppercase tracking-[0.2em] text-cyan">{eyebrow}</div>}
        <h1 className="text-2xl font-semibold md:text-3xl">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-7xl space-y-8 px-4 py-6 md:px-8 md:py-10", className)}>{children}</div>;
}
