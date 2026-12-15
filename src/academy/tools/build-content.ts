/**
 * `npm run content`: docs/academy/*.md + the capture's key list + the captured pictures on disk
 * → src/generated/content.json, the only thing the site reads.
 *
 * Fails the build on any parse or cross-check error. A flow whose screen was never captured is a
 * warning locally (the capture needs a browser) and an error under ACADEMY_STRICT=1, which the
 * Pages workflow sets after it has run the capture.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Content, Flow, Shot } from "../src/content/types.ts";
import { crossCheck, parseFlows } from "./parse-flows.ts";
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
  `${pictured} with a captured screen → ${relative(repo, out)}`,
);
