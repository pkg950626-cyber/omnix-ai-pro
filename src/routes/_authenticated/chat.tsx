import { createFileRoute, Link, Outlet, useNavigate, useParams } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Check, MessageSquarePlus, PanelLeft, Pencil, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDeleteThread, useRenameThread, useThreads, type Conversation } from "@/lib/chat";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/chat")({
  head: () => ({
    meta: [
      { title: "AI Chat — OMNIX AI" },
      { name: "description", content: "Chat with OMNIX AI: streaming answers, saved conversations, file and image understanding and multiple models." },
      { property: "og:title", content: "AI Chat — OMNIX AI" },
      { property: "og:description", content: "Streaming AI chat with saved conversations and multiple models." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ChatLayout,
});

function ThreadRow({ t, active, onDone }: { t: Conversation; active: boolean; onDone: () => void }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(t.title);
  const rename = useRenameThread();
  const del = useDeleteThread();
  const navigate = useNavigate();

  if (editing) {
    return (
      <form
        className="flex items-center gap-1 rounded-lg bg-sidebar-accent px-2 py-1"
        onSubmit={(e) => {
          e.preventDefault();
          rename.mutate({ id: t.id, title }, { onSuccess: () => setEditing(false), onError: (err) => toast.error(err.message) });
        }}
      >
        <Input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus className="h-7 text-xs" aria-label="Conversation name" />
        <button type="submit" className="p-1 text-cyan" aria-label="Save name"><Check className="size-4" /></button>
        <button type="button" className="p-1 text-muted-foreground" onClick={() => setEditing(false)} aria-label="Cancel"><X className="size-4" /></button>
      </form>
    );
  }
  return (
    <div className={cn("group flex items-center gap-1 rounded-lg pr-1 transition-colors hover:bg-sidebar-accent", active && "bg-sidebar-accent shadow-glow")}>
      <Link to="/chat/$threadId" params={{ threadId: t.id }} onClick={onDone} className="min-w-0 flex-1 truncate px-3 py-2 text-sm text-sidebar-foreground/90">
        {t.title}
      </Link>
      <button type="button" onClick={() => setEditing(true)} className="rounded p-1 text-muted-foreground opacity-0 transition hover:text-foreground group-hover:opacity-100 focus:opacity-100" aria-label="Rename conversation">
        <Pencil className="size-3.5" />
      </button>
      <button
        type="button"
        onClick={() => {
          if (!confirm(`Delete "${t.title}"? This can't be undone.`)) return;
          del.mutate(t.id, {
            onSuccess: () => {
              if (active) void navigate({ to: "/chat" });
            },
            onError: (err) => toast.error(err.message),
          });
        }}
        className="rounded p-1 text-muted-foreground opacity-0 transition hover:text-destructive group-hover:opacity-100 focus:opacity-100"
        aria-label="Delete conversation"
      >
        <Trash2 className="size-3.5" />
      </button>
    </div>
  );
}

function ThreadList({ onDone }: { onDone: () => void }) {
  const { data: threads, isLoading } = useThreads();
  const params = useParams({ strict: false });
  const [q, setQ] = useState("");
  const filtered = useMemo(() => (threads ?? []).filter((t) => t.title.toLowerCase().includes(q.toLowerCase())), [threads, q]);
  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <Button asChild variant="hero" className="w-full">
        <Link to="/chat" onClick={onDone}><MessageSquarePlus /> New chat</Link>
      </Button>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chats" className="h-9 pl-8 text-sm" aria-label="Search conversations" />
      </div>
      <div className="-mx-1 flex-1 space-y-0.5 overflow-y-auto px-1">
        {isLoading && <p className="px-3 py-2 text-xs text-muted-foreground">Loading…</p>}
        {!isLoading && filtered.length === 0 && <p className="px-3 py-2 text-xs text-muted-foreground">{q ? "No matching chats." : "No chats yet."}</p>}
        {filtered.map((t) => (
          <ThreadRow key={t.id} t={t} active={params.threadId === t.id} onDone={onDone} />
        ))}
      </div>
    </div>
  );
}

function ChatLayout() {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex h-[calc(100dvh-3.5rem)] lg:h-dvh">
      <aside className="glass hidden w-72 shrink-0 border-y-0 border-l-0 md:block">
        <ThreadList onDone={() => {}} />
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button className="absolute inset-0 bg-background/70 backdrop-blur-sm" onClick={() => setOpen(false)} aria-label="Close chats" />
          <aside className="glass-strong absolute inset-y-0 left-0 w-72">
            <ThreadList onDone={() => setOpen(false)} />
          </aside>
        </div>
      )}
      <div className="relative flex min-w-0 flex-1 flex-col">
        <button onClick={() => setOpen(true)} className="glass absolute left-3 top-3 z-10 rounded-lg p-2 text-muted-foreground hover:text-foreground md:hidden" aria-label="Show chats">
          <PanelLeft className="size-4" />
        </button>
        <Outlet />
      </div>
    </div>
  );
}
