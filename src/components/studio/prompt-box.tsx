import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Wand2, Loader2 } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { enhancePrompt } from "@/lib/studio.functions";

export function PromptBox({ value, onChange, kind, style, placeholder }: { value: string; onChange: (v: string) => void; kind: "image" | "video" | "gif"; style?: string | null; placeholder: string }) {
  const enhance = useServerFn(enhancePrompt);
  const [loading, setLoading] = useState(false);
  return (
    <div className="relative">
      <Textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={4000}
        className="min-h-32 resize-none rounded-xl bg-background/50 pb-12 text-[15px]"
      />
      <Button
        type="button"
        size="sm"
        variant="glass"
        className="absolute bottom-2.5 right-2.5"
        disabled={!value.trim() || loading}
        onClick={async () => {
          setLoading(true);
          try {
            const r = await enhance({ data: { prompt: value, kind, style: style ?? undefined } });
            onChange(r.prompt);
            toast.success("Prompt enhanced");
          } catch (e) {
            toast.error((e as Error).message);
          } finally {
            setLoading(false);
          }
        }}
      >
        {loading ? <Loader2 className="animate-spin" /> : <Wand2 />} Enhance prompt
      </Button>
    </div>
  );
}
