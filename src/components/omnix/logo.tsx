import { cn } from "@/lib/utils";

export function OmnixMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden="true">
      <defs>
        <linearGradient id="omx-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--cyan)" />
          <stop offset="0.5" stopColor="var(--electric)" />
          <stop offset="1" stopColor="var(--violet)" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="11" fill="none" stroke="url(#omx-g)" strokeWidth="2.5" />
      <path d="M5 16h22M16 5v22" stroke="url(#omx-g)" strokeWidth="1.4" strokeLinecap="round" opacity="0.55" />
      <circle cx="16" cy="16" r="4" fill="url(#omx-g)" />
    </svg>
  );
}

export function OmnixLogo({ name = "OMNIX AI", className }: { name?: string; className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <OmnixMark />
      <span className="font-display text-lg font-semibold tracking-tight">{name}</span>
    </span>
  );
}
