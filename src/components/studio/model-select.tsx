import { Lock } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { AiModel } from "./use-studio";

export function ModelSelect({ models, value, onChange }: { models: (AiModel & { locked: boolean })[]; value?: string | undefined; onChange: (v: string) => void }) {
  return (
    <Select {...(value ? { value } : {})} onValueChange={onChange}>
      <SelectTrigger className="w-full bg-background/50"><SelectValue placeholder="Choose a model" /></SelectTrigger>
      <SelectContent>
        {models.map((m) => (
          <SelectItem key={m.id} value={m.id} disabled={m.locked}>
            <span className="flex items-center gap-2">
              {m.locked && <Lock className="size-3" />}
              {m.display_name}
              <span className="text-xs text-muted-foreground">{m.locked ? "Upgrade required" : m.provider}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
