import type { ChatStatus, FileUIPart } from "ai";
import { FileText, Lock, Paperclip, X } from "lucide-react";
import type { RefObject } from "react";
import {
  PromptInput,
  PromptInputActionAddAttachments,
  PromptInputActionMenu,
  PromptInputActionMenuContent,
  PromptInputActionMenuTrigger,
  PromptInputFooter,
  PromptInputHeader,
  PromptInputSelect,
  PromptInputSelectContent,
  PromptInputSelectItem,
  PromptInputSelectTrigger,
  PromptInputSelectValue,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
  usePromptInputAttachments,
  type PromptInputMessage,
} from "@/components/ai-elements/prompt-input";
import type { AiModel } from "@/components/studio/use-studio";
import { toast } from "sonner";

export const CHAT_ACCEPT = "image/png,image/jpeg,image/webp,image/gif,text/plain,text/markdown,text/csv,application/json,.md,.txt,.csv,.json,.js,.ts,.tsx,.py,.html,.css";

function AttachmentChips() {
  const att = usePromptInputAttachments();
  if (!att.files.length) return null;
  return (
    <PromptInputHeader className="px-3 pt-3">
      {att.files.map((f) => (
        <span key={f.id} className="inline-flex max-w-52 items-center gap-2 rounded-lg border border-border bg-muted px-2 py-1 text-xs">
          {f.mediaType?.startsWith("image/") ? (
            <img src={f.url} alt="" className="size-6 rounded object-cover" />
          ) : (
            <FileText className="size-4 text-cyan" />
          )}
          <span className="truncate">{f.filename ?? "file"}</span>
          <button type="button" onClick={() => att.remove(f.id)} className="text-muted-foreground hover:text-foreground" aria-label={`Remove ${f.filename ?? "file"}`}>
            <X className="size-3.5" />
          </button>
        </span>
      ))}
    </PromptInputHeader>
  );
}

export function ChatComposer({
  onSend,
  status,
  onStop,
  models,
  modelId,
  onModelChange,
  textareaRef,
  disabled,
  placeholder = "Message OMNIX…",
}: {
  onSend: (text: string, files: FileUIPart[]) => void | Promise<void>;
  status: ChatStatus;
  onStop?: () => void;
  models: (AiModel & { locked: boolean })[];
  modelId: string | undefined;
  onModelChange: (id: string) => void;
  textareaRef?: RefObject<HTMLTextAreaElement | null>;
  disabled?: boolean;
  placeholder?: string;
}) {
  const busy = status === "submitted" || status === "streaming";
  const handleSubmit = async (message: PromptInputMessage) => {
    const text = message.text.trim();
    if (!text && !message.files.length) return;
    if (busy) return;
    await onSend(text, message.files);
  };
  return (
    <PromptInput
      onSubmit={handleSubmit}
      accept={CHAT_ACCEPT}
      multiple
      maxFiles={4}
      maxFileSize={4 * 1024 * 1024}
      onError={(e) => toast.error(e.code === "max_file_size" ? "Files must be under 4 MB." : e.code === "max_files" ? "Attach up to 4 files." : "That file type isn't supported.")}
      className="glass-strong rounded-2xl"
    >
      <AttachmentChips />
      <PromptInputTextarea ref={textareaRef} autoFocus placeholder={placeholder} disabled={disabled} />
      <PromptInputFooter className="px-2 pb-2">
        <PromptInputTools>
          <PromptInputActionMenu>
            <PromptInputActionMenuTrigger aria-label="Attach files">
              <Paperclip className="size-4" />
            </PromptInputActionMenuTrigger>
            <PromptInputActionMenuContent>
              <PromptInputActionAddAttachments label="Add images or text files" />
            </PromptInputActionMenuContent>
          </PromptInputActionMenu>
          {models.length > 0 && (
            <PromptInputSelect {...(modelId ? { value: modelId } : {})} onValueChange={onModelChange}>
              <PromptInputSelectTrigger className="h-8 max-w-48 text-xs" aria-label="AI model">
                <PromptInputSelectValue placeholder="Model" />
              </PromptInputSelectTrigger>
              <PromptInputSelectContent>
                {models.map((m) => (
                  <PromptInputSelectItem key={m.id} value={m.id} disabled={m.locked}>
                    <span className="flex items-center gap-2">
                      {m.locked && <Lock className="size-3" />}
                      {m.display_name}
                      <span className="text-xs text-muted-foreground">{m.locked ? "Upgrade" : m.provider}</span>
                    </span>
                  </PromptInputSelectItem>
                ))}
              </PromptInputSelectContent>
            </PromptInputSelect>
          )}
        </PromptInputTools>
        <PromptInputSubmit status={status} {...(onStop ? { onStop } : {})} disabled={disabled && !busy} />
      </PromptInputFooter>
    </PromptInput>
  );
}
