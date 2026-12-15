/** Shared class strings and time words for the prototypes. */

export const btn = {
  primary: "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-ink hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50",
  quiet: "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-control bg-bg-surface px-4 py-2 text-sm font-semibold text-text-primary hover:bg-bg-muted disabled:cursor-not-allowed disabled:opacity-50",
  danger: "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-danger-soft px-4 py-2 text-sm font-semibold text-danger-strong hover:bg-danger-strong hover:text-danger-ink disabled:opacity-50",
  chip: "inline-flex min-h-[36px] shrink-0 items-center rounded-full border border-control bg-bg-surface px-3 text-sm text-text-primary hover:bg-bg-muted",
};

export function hhmm(t: number): string {
  return new Date(t).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit", hour12: false });
}

export function dayWord(t: number, now: number): string {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  const n = new Date(now);
  n.setHours(0, 0, 0, 0);
  const diff = Math.round((d.getTime() - n.getTime()) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return d.toLocaleDateString("en-ZA", { weekday: "long" });
}
