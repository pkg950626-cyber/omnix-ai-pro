import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import type { FileUIPart } from "ai";
import { useState } from "react";
import { toast } from "sonner";
import { ChatComposer } from "@/components/chat/composer";
import { OmnixMark } from "@/components/omnix/logo";
import { useModels } from "@/components/studio/use-studio";
import { createThread, setPendingMessage, threadsKey } from "@/lib/chat";

export const Route = createFileRoute("/_authenticated/chat/")({
  head: () => ({
    meta: [
      { title: "New chat — OMNIX AI" },
      { name: "description", content: "Start a new conversation with OMNIX AI." },
      { property: "og:title", content: "New chat — OMNIX AI" },
      { property: "og:description", content: "Start a new conversation with OMNIX AI." },
    ],
  }),
  component: NewChat,
});

const STARTERS = [
  "Explain quantum computing in simple terms",
  "Write a cover letter for a junior designer role",
  "Plan a 3-day trip to Istanbul",
  "Review this code for bugs",
];

function NewChat() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { models, defaultModel } = useModels("chat");
  const [modelId, setModelId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const chosen = modelId ?? defaultModel?.id;

  const start = async (text: string, files: FileUIPart[]) => {
    setBusy(true);
    try {
      const thread = await createThread(chosen);
      setPendingMessage({
        threadId: thread.id,
        text,
        files: files.map((f) => ({ type: "file", mediaType: f.mediaType, url: f.url, ...(f.filename ? { filename: f.filename } : {}) })),
      });
      await qc.invalidateQueries({ queryKey: threadsKey });
      await navigate({ to: "/chat/$threadId", params: { threadId: thread.id } });
    } catch (e) {
      toast.error((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 overflow-y-auto px-4 py-10">
      <div className="text-center">
        <OmnixMark className="mx-auto size-14" />
        <h1 className="mt-4 text-2xl font-semibold md:text-3xl">What can I help you with?</h1>
        <p className="mt-2 text-sm text-muted-foreground">Ask anything, attach images or text files, and pick the model that fits.</p>
      </div>
      <div className="w-full max-w-2xl">
        <ChatComposer onSend={start} status={busy ? "submitted" : "ready"} models={models} modelId={chosen} onModelChange={setModelId} disabled={busy} />
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {STARTERS.map((s) => (
            <button key={s} type="button" disabled={busy} onClick={() => void start(s, [])} className="glass rounded-full px-3 py-1.5 text-xs text-muted-foreground transition hover:text-foreground hover:shadow-glow">
              {s}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
