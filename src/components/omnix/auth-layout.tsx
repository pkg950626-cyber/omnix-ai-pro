import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { OmnixLogo } from "./logo";

export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-12">
      <div className="omnix-aurora"><div className="omnix-grid" /></div>
      <div className="w-full max-w-md">
        <Link to="/" className="mb-8 flex justify-center"><OmnixLogo /></Link>
        <div className="glass ring-signal rounded-3xl p-7 md:p-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
          <h1 className="text-2xl font-semibold">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
        {footer && <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div>}
      </div>
    </div>
  );
}
