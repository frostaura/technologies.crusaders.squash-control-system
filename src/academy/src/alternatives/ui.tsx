import type { ReactNode } from "react";
import { initials } from "./club";

/** Small shared pieces for the prototypes. Each concept keeps its own look; these are only the plumbing. */

export function PhoneFrame({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="mx-auto w-full max-w-[400px]">
      <div className="rounded-[2.2rem] border-[10px] border-text-primary/85 bg-bg-app shadow-lg">
        <div role="region" aria-label={label} className="relative flex h-[720px] max-h-[80vh] min-h-[520px] flex-col overflow-hidden rounded-[1.6rem] bg-bg-app">
          {children}
        </div>
      </div>
    </div>
  );
}

const HUES = ["bg-info-soft text-info-strong", "bg-success-soft text-success-strong", "bg-warning-soft text-warning-strong", "bg-accent-soft text-accent-strong", "bg-danger-soft text-danger-strong"];

export function Avatar({ name, size = "md", ring = false }: { name: string; size?: "sm" | "md" | "lg"; ring?: boolean }) {
  const hue = HUES[[...name].reduce((s, ch) => s + ch.charCodeAt(0), 0) % HUES.length];
  const box = size === "sm" ? "h-7 w-7 text-[11px]" : size === "lg" ? "h-16 w-16 text-xl" : "h-10 w-10 text-sm";
  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${box} ${hue} ${ring ? "ring-2 ring-bg-surface" : ""}`}>
      {initials(name)}
    </span>
  );
}


export function Pill({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "good" | "warn" | "bad" | "info" }) {
  const t = {
    muted: "bg-bg-muted text-text-secondary",
    good: "bg-success-soft text-success-strong",
    warn: "bg-warning-soft text-warning-strong",
    bad: "bg-danger-soft text-danger-strong",
    info: "bg-info-soft text-info-strong",
  }[tone];
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${t}`}>{children}</span>;
}

