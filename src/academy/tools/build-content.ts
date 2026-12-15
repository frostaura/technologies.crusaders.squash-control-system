/**
 * `npm run content`: docs/academy/*.md + the capture's key list + the captured pictures on disk
 * → src/generated/content.json, the only thing the site reads.
 *
 * Fails the build on any parse or cross-check error. A flow whose screen was never captured is a
 * warning locally (the capture needs a browser) and an error under ACADEMY_STRICT=1, which the
 * Pages workflow sets after it has run the capture.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Content, Flow, Shot } from "../src/content/types.ts";
import { crossCheck, parseFlows } from "./parse-flows.ts";
import { appRoutes, missingQuotes, prepareCorpus, uncoveredRoutes, type Exemptions } from "./parity.ts";
import { parseShotList } from "./shot-list.ts";

const here = dirname(fileURLToPath(import.meta.url));
const academy = resolve(here, "..");
const repo = resolve(academy, "../..");
const strict = process.env.ACADEMY_STRICT === "1";

const SOURCES = [
  { file: "docs/academy/players.md", id: "players" },
  { file: "docs/academy/admins.md", id: "admins" },
] as const;

const errors: string[] = [];
const warnings: string[] = [];

const shotList = parseShotList(readFileSync(join(repo, "src/frontend/academy-shots/shots.ts"), "utf8"));
const shots: Record<string, Shot> = {};
for (const s of shotList) {
  const png = join(academy, "public/shots", `${s.key}.png`);
  shots[s.key] = { ...s, src: existsSync(png) ? `shots/${s.key}.png` : undefined };
}

const paths: Content["paths"] = [];
const all: Flow[] = [];
for (const source of SOURCES) {
  const parsed = parseFlows(readFileSync(join(repo, source.file), "utf8"), source.file, source.id);
  errors.push(...parsed.errors);
  paths.push(parsed.path);
  all.push(...parsed.flows);
}
errors.push(...crossCheck(all, new Set(Object.keys(shots))));

// Parity with the product (tools/parity.ts): every screen taught, every quoted label real.
const exempt = JSON.parse(readFileSync(join(academy, "parity-exempt.json"), "utf8")) as Exemptions;
const frontendSrc = join(repo, "src/frontend/src");
const routes = appRoutes(readFileSync(join(frontendSrc, "App.tsx"), "utf8"));
for (const route of uncoveredRoutes(routes, all, exempt)) {
  errors.push(`src/frontend/src/App.tsx: the screen ${route} is taught by no lesson — write its flow in docs/academy, or exempt it with a reason in src/academy/parity-exempt.json`);
}
for (const e of exempt.routes) {
  if (!routes.includes(e.route)) errors.push(`src/academy/parity-exempt.json: ${e.route} is exempted but the app has no such screen any more — remove it`);
}
// What a person reads comes from the app and, at the court and the door, from the firmware's
// screens — so the firmware's sources are part of what a quote may be found in.
const firmware = ["src/iot/court-box", "src/iot/door-gate", "src/iot/shared"].flatMap((d) => sourceFiles(join(repo, d), /\.(h|hpp|cpp)$/));
const corpus = prepareCorpus([...sourceFiles(frontendSrc), ...firmware].map((f) => readFileSync(f, "utf8")));
for (const { flow, quote } of missingQuotes(all, corpus, exempt)) {
  const f = all.find((x) => x.id === flow)!;
  errors.push(`${f.source.file}:${f.source.line} ${flow} quotes "${quote}", which the app's source does not say — the screen changed, or the lesson is wrong`);
}

for (const f of all) {
  if (f.screen && shots[f.screen] && !shots[f.screen].src) {
    (strict ? errors : warnings).push(`${f.source.file}:${f.source.line} ${f.id}: screen ${f.screen} has no captured picture (run make academy-shots)`);
  }
}

for (const w of warnings) console.warn(`warning: ${w}`);
if (errors.length) {
  for (const e of errors) console.error(`error: ${e}`);
  console.error(`\n${errors.length} problem(s) in the academy sources; nothing was written.`);
  process.exit(1);
}

/** Source files under `dir`, tests, generated sketches and build output left out. */
function sourceFiles(dir: string, ext = /\.tsx?$/): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return /^(test|arduino|\.pio|\.venv|node_modules)$/.test(name) ? [] : sourceFiles(p, ext);
    return ext.test(name) && !/\.test\.tsx?$/.test(name) ? [p] : [];
  });
}

const content: Content = {
  paths,
  flows: Object.fromEntries(all.map((f) => [f.id, f])),
  order: all.map((f) => f.id),
  shots,
  builtAt: new Date().toISOString(),
};

const out = join(academy, "src/generated/content.json");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(content, null, 2) + "\n");

const pictured = all.filter((f) => f.screen && shots[f.screen]?.src).length;
console.log(
  `academy: ${all.length} flows (${paths.map((p) => `${p.title} ${all.filter((f) => f.path === p.id).length}`).join(", ")}), ` +
  `${pictured} with a captured screen; ${routes.length} app screens all taught or exempted → ${relative(repo, out)}`,
);
