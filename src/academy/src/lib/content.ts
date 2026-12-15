import data from "../generated/content.json";
import type { Content, Flow, LearningPath, PathId } from "../content/types";

/** Built by `npm run content` from docs/academy; never edited by hand. */
export const content = data as unknown as Content;

export function flow(id: string): Flow | undefined {
  return content.flows[id];
}

export function learningPath(id: PathId): LearningPath {
  return content.paths.find((p) => p.id === id)!;
}

export function flowsOf(id: PathId): Flow[] {
  return content.order.map((f) => content.flows[f]).filter((f) => f.path === id);
}

/** The flow after this one in its own path, or undefined at the path's end. */
export function nextInPath(current: Flow): Flow | undefined {
  const list = flowsOf(current.path);
  return list[list.findIndex((f) => f.id === current.id) + 1];
}

export function previousInPath(current: Flow): Flow | undefined {
  const list = flowsOf(current.path);
  const i = list.findIndex((f) => f.id === current.id);
  return i > 0 ? list[i - 1] : undefined;
}

export const PATH_META: Record<PathId, { label: string; who: string; blurb: string }> = {
  players: {
    label: "Players",
    who: "For members of the club",
    blurb: "Join the club, light a court with your member code, book with partners and keep your minutes topped up.",
  },
  admins: {
    label: "Administrators",
    who: "For the people who run the club",
    blurb: "Look after members and groups, packages and money, courts and schedules, boards, doors and reports.",
  },
};

/** "PLY-03" → "players", by its prefix. */
export function pathOfId(id: string): PathId | undefined {
  if (id.startsWith("PLY-")) return "players";
  if (id.startsWith("ADM-")) return "admins";
  return undefined;
}
