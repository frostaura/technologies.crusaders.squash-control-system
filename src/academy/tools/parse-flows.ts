/**
 * Parses one academy source file (`docs/academy/players.md` or `admins.md`) into a learning path
 * and its flows. Strict and loud: every problem is returned with its file and line, and the
 * build fails on any of them, so a flow the site cannot show never ships half-read.
 *
 * Pure (string in, data out) so it is unit-tested without touching the disk.
 */
import type { Flow, LearningPath, Level, PathId, Section, Step } from "../src/content/types.ts";

export interface ParseResult {
  path: LearningPath;
  flows: Flow[];
  errors: string[];
}

const LEVELS: readonly string[] = ["Foundation", "Core", "Advanced"];
const FLOW_ID = /^(PLY|ADM)-\d{2}$/;

/** The bullet fields a flow carries, by their label in the file. */
const FIELDS = {
  "Who": "who",
  "Starts at": "startsAt",
  "Needs": "needs",
  "Level": "level",
  "Learn first": "learnFirst",
  "What you learn": "whatYouLearn",
  "Screen": "screen",
  "Steps": "steps",
  "You know it worked when": "workedWhen",
  "Variations and refusals": "variations",
  "Where": "where",
} as const;
type FieldKey = (typeof FIELDS)[keyof typeof FIELDS];

const REQUIRED: FieldKey[] = ["who", "startsAt", "level", "whatYouLearn", "steps", "workedWhen"];

interface Draft {
  id: string;
  title: string;
  line: number;
  section: string;
  scalars: Partial<Record<FieldKey, string>>;
  steps: Step[];
  variations: string[];
  seen: Set<FieldKey>;
}

export function parseFlows(markdown: string, file: string, pathId: PathId): ParseResult {
  const errors: string[] = [];
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const at = (i: number) => `${file}:${i + 1}`;

  let title = "";
  const intro: string[] = [];
  const sections: Section[] = [];
  const flows: Flow[] = [];
  let section: Section | null = null;
  let draft: Draft | null = null;
  /** The list field the indented lines currently belong to. */
  let list: "steps" | "variations" | null = null;
  /** The last thing a continuation line would extend. */
  let tail: ((more: string) => void) | null = null;

  const finish = () => {
    if (!draft) return;
    const d = draft;
    for (const key of REQUIRED) {
      if (!d.seen.has(key)) errors.push(`${at(d.line - 1)} ${d.id}: missing "${labelOf(key)}"`);
    }
    if (d.seen.has("steps") && d.steps.length === 0) errors.push(`${at(d.line - 1)} ${d.id}: "Steps" has no numbered step`);
    const level = (d.scalars.level ?? "").trim();
    if (d.seen.has("level") && !LEVELS.includes(level)) {
      errors.push(`${at(d.line - 1)} ${d.id}: level "${level}" is not one of ${LEVELS.join(", ")}`);
    }
    const learn = (d.scalars.learnFirst ?? "").trim();
    const learnFirst = /^none\b/i.test(learn) || learn === "" ? [] : (learn.match(/\b(?:PLY|ADM)-\d{2}\b/g) ?? []);
    const screenRaw = (d.scalars.screen ?? "").trim().replace(/^`|`$/g, "");
    flows.push({
      id: d.id,
      title: d.title,
      path: pathId,
      section: d.section,
      who: d.scalars.who?.trim() ?? "",
      startsAt: d.scalars.startsAt?.trim() ?? "",
      needs: d.scalars.needs?.trim() ?? "",
      level: level as Level,
      learnFirst,
      whatYouLearn: d.scalars.whatYouLearn?.trim() ?? "",
      screen: screenRaw && !/^none$/i.test(screenRaw) ? screenRaw : undefined,
      steps: d.steps,
      workedWhen: d.scalars.workedWhen?.trim() ?? "",
      variations: d.variations,
      where: d.scalars.where?.trim() ?? "",
      source: { file, line: d.line },
    });
    draft = null;
    list = null;
    tail = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trimEnd();

    if (/^#\s+/.test(line)) {
      title = line.replace(/^#\s+/, "").trim();
      continue;
    }
    if (/^##\s+/.test(line) && !/^###/.test(line)) {
      finish();
      section = { title: line.replace(/^##\s+/, "").trim(), lede: "", flowIds: [] };
      sections.push(section);
      continue;
    }
    const flowHead = /^###\s+(\S+)\s+(.+)$/.exec(line);
    if (flowHead) {
      finish();
      const [, id, flowTitle] = flowHead;
      if (!FLOW_ID.test(id)) {
        errors.push(`${at(i)} "${id}" is not a flow id (PLY-nn or ADM-nn)`);
        continue;
      }
      if (!section) {
        errors.push(`${at(i)} ${id} sits under no "## Section" heading`);
        section = { title: "Flows", lede: "", flowIds: [] };
        sections.push(section);
      }
      section.flowIds.push(id);
      draft = { id, title: flowTitle.trim(), line: i + 1, section: section.title, scalars: {}, steps: [], variations: [], seen: new Set() };
      continue;
    }
    if (/^---+$/.test(line.trim())) continue;
    if (line.trim() === "") {
      tail = null;
      continue;
    }

    if (!draft) {
      // Prose: the path's intro before any section, a section's lede after its heading.
      if (section) section.lede = joinText(section.lede, line.trim());
      else if (title) intro.push(line.trim());
      continue;
    }

    const field = /^- \*\*([^*]+?):\*\*\s*(.*)$/.exec(line);
    if (field) {
      const label = field[1].trim();
      const key = (FIELDS as Record<string, FieldKey>)[label];
      list = null;
      tail = null;
      if (!key) {
        errors.push(`${at(i)} ${draft.id}: unknown field "${label}"`);
        continue;
      }
      if (draft.seen.has(key)) errors.push(`${at(i)} ${draft.id}: "${label}" given twice`);
      draft.seen.add(key);
      const value = field[2].trim();
      if (key === "steps" || key === "variations") {
        list = key;
        if (value) {
          // A one-line list ("Variations and refusals: none") reads as one item.
          if (key === "variations") draft.variations.push(value);
          else errors.push(`${at(i)} ${draft.id}: "Steps" must be a numbered list on the lines below`);
        }
        continue;
      }
      const d = draft;
      d.scalars[key] = value;
      tail = (more) => { d.scalars[key] = joinText(d.scalars[key] ?? "", more); };
      continue;
    }

    const indent = raw.length - raw.trimStart().length;
    const body = raw.trim();
    const d = draft;

    if (list === "steps") {
      const numbered = /^(\d+)\.\s+(.*)$/.exec(body);
      if (numbered && indent <= 4) {
        const step: Step = { text: numbered[2].trim(), items: [] };
        d.steps.push(step);
        tail = (more) => { step.text = joinText(step.text, more); };
        continue;
      }
      const bullet = /^[-*]\s+(.*)$/.exec(body);
      const last = d.steps[d.steps.length - 1];
      if (bullet && last) {
        last.items.push(bullet[1].trim());
        const idx = last.items.length - 1;
        tail = (more) => { last.items[idx] = joinText(last.items[idx], more); };
        continue;
      }
    }
    if (list === "variations") {
      const bullet = /^[-*]\s+(.*)$/.exec(body);
      if (bullet && indent >= 1) {
        d.variations.push(bullet[1].trim());
        const idx = d.variations.length - 1;
        tail = (more) => { d.variations[idx] = joinText(d.variations[idx], more); };
        continue;
      }
    }
    if (tail && indent >= 1) {
      tail(body);
      continue;
    }
    errors.push(`${at(i)} ${draft.id}: cannot read this line: ${body.slice(0, 80)}`);
  }
  finish();

  if (!title) errors.push(`${file}:1 no "# Title" line`);
  if (flows.length === 0) errors.push(`${file}:1 no flows`);

  return {
    path: { id: pathId, title, intro: intro.join(" "), sections: sections.filter((s) => s.flowIds.length > 0) },
    flows,
    errors,
  };
}

/**
 * Checks across both files: ids unique, every "Learn first" names a flow that exists and comes
 * earlier in the learner's order, every "Screen" names a known capture key.
 */
export function crossCheck(flows: Flow[], screenKeys: Set<string>): string[] {
  const errors: string[] = [];
  const position = new Map<string, number>();
  flows.forEach((f, i) => {
    const where = `${f.source.file}:${f.source.line}`;
    if (position.has(f.id)) errors.push(`${where} ${f.id} is used twice`);
    else position.set(f.id, i);
  });
  flows.forEach((f, i) => {
    const where = `${f.source.file}:${f.source.line}`;
    for (const dep of f.learnFirst) {
      const p = position.get(dep);
      if (p === undefined) errors.push(`${where} ${f.id}: "Learn first" names ${dep}, which does not exist`);
      else if (p >= i) errors.push(`${where} ${f.id}: "Learn first" names ${dep}, which comes later in the path`);
    }
    if (f.screen && !screenKeys.has(f.screen)) errors.push(`${where} ${f.id}: "Screen" names ${f.screen}, which the capture does not know`);
  });
  return errors;
}

function labelOf(key: FieldKey): string {
  return Object.entries(FIELDS).find(([, v]) => v === key)?.[0] ?? key;
}

function joinText(a: string, b: string): string {
  return a ? `${a} ${b}` : b;
}
