/**
 * The academy's content model: what `tools/build-content.ts` parses out of `docs/academy/*.md`
 * and writes to `src/generated/content.json`. The site reads nothing else.
 */

export type Level = "Foundation" | "Core" | "Advanced";
export const LEVELS: readonly Level[] = ["Foundation", "Core", "Advanced"];

export type PathId = "players" | "admins";

/** One numbered step. `items` are its nested bullet lines, in order. */
export interface Step {
  text: string;
  items: string[];
}

export interface Flow {
  id: string;
  title: string;
  path: PathId;
  section: string;
  who: string;
  startsAt: string;
  needs: string;
  level: Level;
  learnFirst: string[];
  whatYouLearn: string;
  /** A captured screen key, when the flow names one. */
  screen?: string;
  steps: Step[];
  workedWhen: string;
  variations: string[];
  where: string;
  /** Where the flow is written down, for "Edit this flow". */
  source: { file: string; line: number };
}

export interface Section {
  title: string;
  lede: string;
  flowIds: string[];
}

export interface LearningPath {
  id: PathId;
  title: string;
  intro: string;
  sections: Section[];
}

export interface Shot {
  key: string;
  device: "phone" | "laptop";
  title: string;
  /** Relative URL of the captured picture, when the capture produced one. */
  src?: string;
}

export interface Content {
  paths: LearningPath[];
  flows: Record<string, Flow>;
  /** Every flow id, players first, each path in its learning order. */
  order: string[];
  shots: Record<string, Shot>;
  builtAt: string;
}
