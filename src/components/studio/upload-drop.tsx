import { useRef, useState } from "react";
import { toast } from "sonner";
import { Upload, X, Loader2 } from "lucide-react";
import { uploadToMedia } from "./use-studio";

export function UploadDrop({ accept, label, value, onChange, maxMb = 50 }: { accept: string; label: string; value: { path: string; preview: string; type: string } | null; onChange: (v: { path: string; preview: string; type: string } | null) => void; maxMb?: number }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <input
        ref={ref}
        type="file"
        accept={accept}
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          if (f.size > maxMb * 1024 * 1024) { toast.error(`File must be under ${maxMb} MB`); return; }
          setBusy(true);
          try {
            const path = await uploadToMedia(f, f.name);
            onChange({ path, preview: URL.createObjectURL(f), type: f.type });
          } catch (err) {
            toast.error((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
      {value ? (
        <div className="relative overflow-hidden rounded-xl border border-border">
          {value.type.startsWith("video") ? (
            <video src={value.preview} className="max-h-48 w-full object-cover" muted controls />
          ) : (
            <img src={value.preview} alt="Uploaded source" className="max-h-48 w-full object-cover" />
          )}
          <button onClick={() => onChange(null)} className="glass-strong absolute right-2 top-2 rounded-full p-1" aria-label="Remove file"><X className="size-4" /></button>
        </div>
      ) : (
        <button type="button" onClick={() => ref.current?.click()} disabled={busy} className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground transition hover:border-primary/60 hover:text-foreground">
          {busy ? <Loader2 className="size-5 animate-spin" /> : <Upload className="size-5 text-cyan" />}
          {busy ? "Uploading…" : label}
        </button>
      )}
    </div>
  );
}
