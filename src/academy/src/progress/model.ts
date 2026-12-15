/**
 * Learning progress: plain data and pure functions. Kept on the reader's own device
 * (`store.ts`); the academy sends nothing anywhere.
 *
 * A step is *seen* once it has been the current step; a flow is *done* only when the reader says
 * so — "Finish" on its last step, or "Mark as done". Seeing every step is not finishing.
 */
export interface Progress {
  version: 1;
  /** flow id → the 1-based steps seen. */
  seen: Record<string, number[]>;
  /** flow id → when it was marked done (ISO). */
  done: Record<string, string>;
  /** Where the reader last was, for "Pick up where you left off". */
  last?: { flow: string; step: number };
}

export const EMPTY: Progress = { version: 1, seen: {}, done: {} };

export function markSeen(p: Progress, flow: string, step: number): Progress {
  const had = p.seen[flow] ?? [];
  const last = { flow, step };
  if (had.includes(step)) {
    return p.last?.flow === flow && p.last.step === step ? p : { ...p, last };
  }
  return { ...p, seen: { ...p.seen, [flow]: [...had, step].sort((a, b) => a - b) }, last };
}

export function setDone(p: Progress, flow: string, done: boolean, now = new Date()): Progress {
  if (done === Boolean(p.done[flow])) return p;
  const next = { ...p.done };
  if (done) next[flow] = now.toISOString();
  else delete next[flow];
  return { ...p, done: next };
}

export function isDone(p: Progress, flow: string): boolean {
  return Boolean(p.done[flow]);
}

/** How many of these flows are done. */
export function doneCount(p: Progress, flowIds: string[]): number {
  return flowIds.filter((id) => p.done[id]).length;
}

/** The first flow in this order that is not done, else undefined (the path is complete). */
export function nextUp(p: Progress, flowIds: string[]): string | undefined {
  return flowIds.find((id) => !p.done[id]);
}

/**
 * Reads a stored value defensively: anything that is not a version-1 progress object (another
 * build's shape, a hand edit, a truncated write) starts the reader over rather than crashing.
 */
export function revive(raw: string | null, known: Set<string>): Progress {
  if (!raw) return EMPTY;
  try {
    const v = JSON.parse(raw) as Partial<Progress>;
    if (v?.version !== 1 || typeof v.seen !== "object" || typeof v.done !== "object" || !v.seen || !v.done) return EMPTY;
    const seen: Progress["seen"] = {};
    for (const [id, steps] of Object.entries(v.seen)) {
      if (known.has(id) && Array.isArray(steps)) seen[id] = steps.filter((n) => Number.isInteger(n) && n > 0);
    }
    const done: Progress["done"] = {};
    for (const [id, at] of Object.entries(v.done)) if (known.has(id) && typeof at === "string") done[id] = at;
    const last = v.last && known.has(v.last.flow) && Number.isInteger(v.last.step) ? v.last : undefined;
    return { version: 1, seen, done, last };
  } catch {
    return EMPTY;
  }
}
