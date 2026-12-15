import type { Flow } from "./types";

export interface Hit {
  flow: Flow;
  score: number;
  /** Where the best match was found, for the result's snippet. */
  snippet: string;
}

/** Lower-case, strip markdown marks and accents, so "**"Book"**" matches "book". */
export function normalise(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[*`_"“”‘’]/g, "")
    .toLowerCase();
}

function terms(q: string): string[] {
  return normalise(q).split(/[^a-z0-9-]+/).filter((t) => t.length > 1 || /\d/.test(t));
}

/**
 * Every term must appear somewhere in the flow; a flow scores by where: its id and title weigh
 * most, then what it teaches, then its steps, then the rest.
 */
export function search(flows: Flow[], query: string, limit = 50): Hit[] {
  const ts = terms(query);
  if (ts.length === 0) return [];
  const hits: Hit[] = [];
  for (const flow of flows) {
    const fields: [string, number][] = [
      [flow.id + " " + flow.title, 8],
      [flow.whatYouLearn, 4],
      [flow.section, 3],
      [flow.steps.map((s) => [s.text, ...s.items].join(" ")).join(" "), 2],
      [[flow.workedWhen, ...flow.variations, flow.startsAt, flow.who].join(" "), 1],
    ];
    const lowered = fields.map(([text, w]) => [normalise(text), w] as const);
    let score = 0;
    let all = true;
    for (const t of ts) {
      let best = 0;
      for (const [text, w] of lowered) if (text.includes(t)) best = Math.max(best, w);
      if (best === 0) { all = false; break; }
      score += best;
    }
    if (!all) continue;
    hits.push({ flow, score, snippet: snippetFor(flow, ts) });
  }
  return hits.sort((a, b) => b.score - a.score || a.flow.id.localeCompare(b.flow.id)).slice(0, limit);
}

function snippetFor(flow: Flow, ts: string[]): string {
  const candidates = [flow.whatYouLearn, ...flow.steps.flatMap((s) => [s.text, ...s.items]), ...flow.variations];
  return candidates.find((c) => ts.some((t) => normalise(c).includes(t))) ?? flow.whatYouLearn;
}
