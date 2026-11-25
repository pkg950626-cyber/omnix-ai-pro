import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type FileUIPart, type UIMessage } from "ai";
import { useEffect, useMemo, useRef, useState } from "react";
import { CopyIcon, RefreshCcwIcon, CheckIcon } from "lucide-react";
import { toast } from "sonner";
import { Conversation, ConversationContent, ConversationEmptyState, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageAction, MessageActions, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { ChatComposer } from "@/components/chat/composer";
import { OmnixMark } from "@/components/omnix/logo";
import { useModels } from "@/components/studio/use-studio";
import { supabase } from "@/integrations/supabase/client";
import { accountQueryKey } from "@/lib/auth";
import { loadThreadMessages, takePendingMessage, threadMessagesKey, threadsKey } from "@/lib/chat";

const messagesQuery = (id: string) =>
  queryOptions({ queryKey: threadMessagesKey(id), queryFn: () => loadThreadMessages(id), staleTime: Infinity });

export const Route = createFileRoute("/_authenticated/chat/$threadId")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(messagesQuery(params.threadId)),
  head: () => ({
    meta: [
      { title: "Chat — OMNIX AI" },
      { name: "description", content: "Your saved OMNIX AI conversation." },
      { property: "og:title", content: "Chat — OMNIX AI" },
      { property: "og:description", content: "Your saved OMNIX AI conversation." },
    ],
  }),
  component: ThreadPage,
  errorComponent: ({ error }) => (
    <div className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground">Couldn't open this chat: {error instanceof Error ? error.message : "unknown error"}</div>
  ),
});

function ThreadPage() {
  const { threadId } = Route.useParams();
  return <ChatWindow key={threadId} threadId={threadId} />;
}

function readError(err: Error | undefined) {
  if (!err) return null;
  try {
    const j = JSON.parse(err.message) as { error?: string };
    return j.error ?? err.message;
  } catch {
    return err.message || "Something went wrong.";
  }
}

function ChatWindow({ threadId }: { threadId: string }) {
  const qc = useQueryClient();
  const { data: initial } = useSuspenseQuery(messagesQuery(threadId));
  const { models, defaultModel } = useModels("chat");
  const [modelId, setModelId] = useState<string>();
  const chosen = modelId ?? defaultModel?.id;
  const modelRef = useRef(chosen);
  modelRef.current = chosen;
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const transport = useMemo(
    () =>
      new DefaultChatTransport<UIMessage>({
        api: "/api/chat",
        headers: async (): Promise<Record<string, string>> => {
          const { data } = await supabase.auth.getSession();
          const token = data.session?.access_token;
          return token ? { Authorization: `Bearer ${token}` } : {};
        },
        prepareSendMessagesRequest: ({ messages, trigger }) => {
          const last = [...messages].reverse().find((m) => m.role === "user");
          return {
            body: {
              threadId,
              trigger,
              ...(modelRef.current ? { modelId: modelRef.current } : {}),
              ...(last ? { message: { id: last.id, role: "user", parts: last.parts } } : {}),
            },
          };
        },
      }),
    [threadId],
  );

  const { messages, sendMessage, status, stop, regenerate, error } = useChat({
    id: threadId,
    messages: initial,
    transport,
    onFinish: () => {
      void qc.invalidateQueries({ queryKey: threadsKey });
      void qc.invalidateQueries({ queryKey: accountQueryKey });
      qc.removeQueries({ queryKey: threadMessagesKey(threadId) });
    },
    onError: () => {
      void qc.invalidateQueries({ queryKey: accountQueryKey });
    },
  });

  // Send the first message typed on the "new chat" screen exactly once.
  const sentPending = useRef(false);
  useEffect(() => {
    if (sentPending.current) return;
    sentPending.current = true;
    const pending = takePendingMessage(threadId);
    if (pending) void sendMessage({ text: pending.text, files: pending.files });
  }, [threadId, sendMessage]);

  useEffect(() => {
    if (status === "ready" || status === "error") textareaRef.current?.focus();
  }, [status]);

  const send = (text: string, files: FileUIPart[]) => {
    void sendMessage(files.length ? { text, files } : { text });
  };

  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      toast.error("Couldn't copy to clipboard.");
    }
  };

  const errText = readError(error);
  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Conversation className="min-h-0">
        <ConversationContent className="mx-auto w-full max-w-3xl px-4 pb-6 pt-14 md:pt-8">
          {messages.length === 0 ? (
            <ConversationEmptyState icon={<OmnixMark className="size-12" />} title="Start the conversation" description="Ask anything to begin." />
          ) : (
            messages.map((m) => {
              const text = m.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
              const files = m.parts.filter((p): p is FileUIPart => p.type === "file");
              return (
                <Message from={m.role} key={m.id}>
                  {m.role === "assistant" && <OmnixMark className="size-6" />}
                  {files.length > 0 && (
                    <div className="ml-auto flex flex-wrap justify-end gap-2">
                      {files.map((f, i) =>
                        f.mediaType.startsWith("image/") ? (
                          <img key={i} src={f.url} alt={f.filename ?? "Attached image"} className="max-h-48 rounded-xl border border-border object-cover" />
                        ) : (
                          <span key={i} className="rounded-lg border border-border bg-muted px-3 py-1.5 text-xs">{f.filename ?? "Attached file"}</span>
                        ),
                      )}
                    </div>
                  )}
                  {text && (
                    <MessageContent className="group-[.is-user]:bg-primary group-[.is-user]:text-primary-foreground">
                      {m.role === "assistant" ? <MessageResponse>{text}</MessageResponse> : <p className="whitespace-pre-wrap">{text}</p>}
                    </MessageContent>
                  )}
                  {m.role === "assistant" && text && !(status === "streaming" && m.id === lastAssistant?.id) && (
                    <MessageActions>
                      <MessageAction tooltip="Copy" onClick={() => void copy(m.id, text)}>
                        {copied === m.id ? <CheckIcon className="size-3.5" /> : <CopyIcon className="size-3.5" />}
                      </MessageAction>
                      {m.id === lastAssistant?.id && status === "ready" && (
                        <MessageAction tooltip="Regenerate" onClick={() => void regenerate()}>
                          <RefreshCcwIcon className="size-3.5" />
                        </MessageAction>
                      )}
                    </MessageActions>
                  )}
                </Message>
              );
            })
          )}
          {status === "submitted" && (
            <Message from="assistant">
              <OmnixMark className="size-6" />
              <Shimmer className="text-sm">Thinking…</Shimmer>
            </Message>
          )}
          {errText && status === "error" && (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {errText}
              {messages.at(-1)?.role === "user" && (
                <button type="button" onClick={() => void regenerate()} className="ml-3 underline underline-offset-4">Try again</button>
              )}
            </div>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>
      <div className="mx-auto w-full max-w-3xl px-4 pb-4">
        <ChatComposer onSend={send} status={status} onStop={stop} models={models} modelId={chosen} onModelChange={setModelId} textareaRef={textareaRef} />
        <p className="mt-2 text-center text-xs text-muted-foreground">OMNIX can make mistakes. Check important information.</p>
      </div>
    </div>
  );
}
