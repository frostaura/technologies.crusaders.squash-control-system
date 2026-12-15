import type { ReactNode } from "react";
import type { Level } from "../content/types";

const LEVEL_STYLE: Record<Level, string> = {
  Foundation: "bg-success-soft text-success-strong",
  Core: "bg-info-soft text-info-strong",
  Advanced: "bg-warning-soft text-warning-strong",
};

export function LevelChip({ level }: { level: Level }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${LEVEL_STYLE[level]}`}>
      {level}
    </span>
  );
}

export function FlowId({ id }: { id: string }) {
  return <span className="font-mono text-xs font-medium tracking-wide text-text-muted">{id}</span>;
}

export function ProgressBar({ done, total, label }: { done: number; total: number; label: string }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
        <span className="text-text-secondary">{label}</span>
        <span className="font-mono text-xs text-text-muted">{done} of {total} done</span>
      </div>
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}
        aria-valuetext={`${done} of ${total} flows done`} className="h-2 overflow-hidden rounded-full bg-bg-muted">
        <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Tick({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={`h-5 w-5 shrink-0 ${className}`}>
      <circle cx="10" cy="10" r="9" className="fill-success-solid" />
      <path d="M6 10.5l2.5 2.5L14 7.5" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Ring({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={`h-5 w-5 shrink-0 ${className}`}>
      <circle cx="10" cy="10" r="8.5" fill="none" className="stroke-control" strokeWidth="1.5" />
    </svg>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-border bg-bg-surface shadow-xs ${className}`}>{children}</div>;
}

export function PageTitle({ eyebrow, title, lede }: { eyebrow?: ReactNode; title: ReactNode; lede?: ReactNode }) {
  return (
    <header className="mb-6">
      {eyebrow && <div className="mb-2 text-sm text-text-secondary">{eyebrow}</div>}
      <h1 className="text-3xl text-text-primary sm:text-4xl">{title}</h1>
      {lede && <p className="mt-3 max-w-prose text-lg text-text-secondary">{lede}</p>}
    </header>
  );
}

export const buttonPrimary =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-ink hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50";
export const buttonOutline =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-control bg-bg-surface px-4 py-2 text-sm font-semibold text-text-primary hover:bg-bg-muted disabled:cursor-not-allowed disabled:opacity-50";
