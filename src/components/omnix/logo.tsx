import { useId } from "react";
import { cn } from "@/lib/utils";

/** Original OMNIX mark: a hexagonal frame with an "X" core. */
export function OmnixMark({ className }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8 shrink-0", className)} role="img" aria-label="OMNIX AI PRO">
      <defs>
        <linearGradient id={`omx-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22d3ee" />
          <stop offset="0.5" stopColor="#3b82f6" />
          <stop offset="1" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="30" height="30" rx="8" fill="#070b1a" stroke={`url(#omx-${id})`} strokeWidth="1.2" />
      <path d="M16 5.5 25 10.75v10.5L16 26.5 7 21.25v-10.5Z" fill="none" stroke={`url(#omx-${id})`} strokeWidth="2" strokeLinejoin="round" />
      <path d="M11.5 11.5 20.5 20.5M20.5 11.5 11.5 20.5" stroke={`url(#omx-${id})`} strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="16" cy="16" r="1.8" fill="#e0f2fe" />
    </svg>
  );
}

export function OmnixLogo({ name = "OMNIX AI PRO", className }: { name?: string; className?: string }) {
  return (
    <span className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <OmnixMark />
      <span className="truncate font-display text-lg font-semibold tracking-tight">{name}</span>
    </span>
  );
}
