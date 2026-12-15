/**
 * Parity between the academy and the product, checked mechanically on every build.
 *
 * 1. **Every screen is taught.** Every route the app declares in `src/frontend/src/App.tsx`
 *    (redirects, the dev gallery and the catch-all aside) must be named, as a `/address` in code
 *    marks, by at least one lesson — or be listed in `parity-exempt.json` with the reason it is
 *    not a lesson of its own. A new screen with no lesson fails the build.
 * 2. **Every quoted word is real.** Every on-screen label a lesson quotes as **"…"** must appear
 *    word for word in the frontend's source, or the lesson describes a screen that no longer says
 *    it. A label assembled at run time (a count, a name) is matched by its fixed parts; a quote
 *    that cannot be matched that way is listed in `parity-exempt.json` with its reason.
 *
 * Pure functions over strings, so the rules are unit-tested; `build-content.ts` feeds them.
 */
import type { Flow } from "../src/content/types.ts";

export interface Exemptions {
  /** Routes that are deliberately not a lesson's own address. */
  routes: { route: string; reason: string }[];
  /** Quoted labels that are not literal source text (e.g. copy from the court box firmware). */
  quotes: { quote: string; reason: string }[];
}

const NOT_A_SCREEN = new Set(["*", "/dev/primitives"]);

/** The routes the app renders a page for: every `<Route path=… element={<X…` that is not a redirect. */
export function appRoutes(appTsx: string): string[] {
  const out: string[] = [];
  for (const m of appTsx.matchAll(/<Route\s+path="([^"]+)"\s+element=\{([^\n]*)/g)) {
    const [, path, element] = m;
    // A redirect may be wrapped (`<RequireAuth><ReportsRedirect />`): any Redirect in the element.
    if (NOT_A_SCREEN.has(path) || /<\w*Redirect/.test(element)) continue;
    out.push(path);
  }
  return [...new Set(out)];
}

/** Every `/address` a lesson writes in code marks, anywhere in it. */
export function addressesIn(flow: Flow): string[] {
  const text = [
    flow.startsAt, flow.needs, flow.whatYouLearn, flow.workedWhen, flow.where,
    ...flow.steps.flatMap((s) => [s.text, ...s.items]), ...flow.variations,
  ].join("\n");
  return [...text.matchAll(/`(\/[^`\s]*)`/g)].map((m) => m[1].split(/[?#]/)[0]);
}

/** `/bookings/:bookingId` matches `/bookings/{id}`, `/bookings/:bookingId` or `/bookings/abc`. */
export function routeMatches(route: string, address: string): boolean {
  const pattern = route
    .split("/")
    .map((seg) => (seg.startsWith(":") ? "[^/]+" : seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
    .join("/");
  return new RegExp(`^${pattern}/?$`).test(address);
}

export function uncoveredRoutes(routes: string[], flows: Flow[], exempt: Exemptions): string[] {
  const addresses = flows.flatMap(addressesIn).filter((a) => !a.startsWith("/api/"));
  const excused = new Set(exempt.routes.map((r) => r.route));
  return routes.filter((r) => !excused.has(r) && !addresses.some((a) => routeMatches(r, a)));
}

/** Every **"…"** a lesson quotes, with the flow it is in. */
export function quotesIn(flow: Flow): string[] {
  const text = [
    flow.title, flow.startsAt, flow.needs, flow.whatYouLearn, flow.workedWhen,
    ...flow.steps.flatMap((s) => [s.text, ...s.items]), ...flow.variations,
  ].join("\n");
  return [...text.matchAll(/\*\*"([^"]+?)"\*\*/g)].map((m) => m[1]);
}

/** Folds typographic variants so a curly apostrophe in source matches a straight one in a lesson. */
export function fold(s: string): string {
  return s
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, "...")
    .replace(/[–—]/g, "-")
    .replace(/\u00A0|\u202F/g, " ")
    .replace(/\\'/g, "'")
    .replace(/\s+/g, " ");
}

/**
 * The example values lessons put where the app shows a run-time value: the demo partners, a
 * device name, days and months. They split a quote the way a `${…}` splits its source.
 */
const EXAMPLE_VALUES = /\b(?:Sam|Alex|Jordan|Lerato|Thabo|iPhone|Court \d+|Mon|Tue|Wed|Thu|Fri|Sat|Sun|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/;

/**
 * Whether a quoted label is in the source. Literal first; then, for a label with run-time parts,
 * its fixed parts: the quote is split at every number, ellipsis, `{placeholder}`, `<placeholder>`,
 * N or M, or example value, and each fixed run must appear in the source — allowing one word at
 * either end of a run to belong to the value (a unit, "minutes", sits beside its number).
 */
export function quoteFound(quote: string, corpus: string): boolean {
  const q = fold(quote).trim();
  if (q.length === 0) return true;
  if (corpus.includes(q)) return true;
  const holes = new RegExp(`\\{[^}]*\\}|<[^>]*>|\\.\\.\\.|R\\d[\\d.,]*|\\b[NM]\\b|\\d+(?:[.,:%]\\d*)*%?|${EXAMPLE_VALUES.source}|["']`, "g");
  const parts = q
    .split(holes)
    .map((p) => p.trim().replace(/^[\s,.;:!?()-]+|[\s,;:(-]+$/g, ""))
    .filter((p) => p.length >= 3);
  if (parts.length === 0) return holes.test(q);
  return parts.every((p) => partFound(p, corpus));
}

function partFound(part: string, corpus: string): boolean {
  if (corpus.includes(part)) return true;
  const words = part.split(" ");
  const tries = [words.slice(1), words.slice(0, -1), words.slice(1, -1)];
  return tries.some((w) => {
    const t = w.join(" ").replace(/^[\s,.;:!?()-]+|[\s,;:(-]+$/g, "");
    return t.length < 3 || corpus.includes(t);
  });
}

/**
 * The frontend's source as the screens actually say it: string concatenations across lines
 * (`"…" + "…"`) joined, and every template literal with holes (`${…}`) kept as a pattern, so a
 * lesson that quotes an assembled sentence with its example values filled in still matches.
 */
export interface Corpus {
  text: string;
  templates: RegExp[];
}

export function prepareCorpus(files: string[]): Corpus {
  const texts: string[] = [];
  const templates: RegExp[] = [];
  // File by file: one stray backtick must not invert the pairing of every file after it.
  for (const raw of files) {
    // Only a piece closed and opened by the SAME mark is one string continued: joining a template to
    // a "…" string would leave a backtick unpaired and invert every template after it in the file.
    const joined = raw.replace(/(["'`])\s*\+\s*\1/g, "");
    texts.push(fold(joined));
    // Comments are prose, and their `code marks` would pair with a template's backtick.
    const code = fold(joined.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|\s)\/\/[^\n]*/g, "$1"));
    for (const body of templateBodies(code)) {
      const fixed = body.split("\u0000");
      if (fixed.length < 2 || fixed.join("").replace(/[^A-Za-z]/g, "").length < 12) continue;
      templates.push(new RegExp(fixed.map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".{0,80}?")));
    }
  }
  return { text: texts.join("\n"), templates };
}

/** Every backtick template's text, each `${…}` (nested templates and all) replaced by U+0000. */
function templateBodies(src: string): string[] {
  const out: string[] = [];
  let i = 0;
  while ((i = src.indexOf("`", i)) !== -1) {
    const [body, end] = readTemplate(src, i + 1);
    if (body.includes("\u0000")) out.push(body);
    i = end + 1;
  }
  return out;
}

function readTemplate(src: string, start: number): [string, number] {
  let body = "";
  let i = start;
  while (i < src.length && src[i] !== "`") {
    if (src[i] === "\\") { body += src[i + 1] ?? ""; i += 2; continue; }
    if (src[i] === "$" && src[i + 1] === "{") {
      let depth = 1;
      i += 2;
      while (i < src.length && depth > 0) {
        if (src[i] === "`") { i = readTemplate(src, i + 1)[1] + 1; continue; }
        if (src[i] === "{") depth++;
        else if (src[i] === "}") depth--;
        i++;
      }
      body += "\u0000";
      continue;
    }
    body += src[i++];
  }
  return [body, i];
}

/**
 * A quote is checked sentence by sentence: each must be literal source text, a template with its
 * values filled in, or fixed parts around example values (`quoteFound`).
 */
export function quoteInCorpus(quote: string, corpus: Corpus): boolean {
  const q = fold(quote).trim();
  if (corpus.text.includes(q)) return true;
  const sentences = q.split(/(?<=[.!?])\s+(?=[A-Z…])/).map((x) => x.trim()).filter(Boolean);
  return sentences.every((s) => quoteFound(s, corpus.text) || corpus.templates.some((t) => t.test(s)));
}

export function missingQuotes(flows: Flow[], corpus: Corpus, exempt: Exemptions): { flow: string; quote: string }[] {
  const excused = new Set(exempt.quotes.map((q) => fold(q.quote)));
  const out: { flow: string; quote: string }[] = [];
  for (const f of flows) {
    for (const quote of quotesIn(f)) {
      if (excused.has(fold(quote))) continue;
      if (!quoteInCorpus(quote, corpus)) out.push({ flow: f.id, quote });
    }
  }
  return out;
}
